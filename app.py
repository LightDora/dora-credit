"""
DORA CREDIT ♡ — Сервер (финальная версия)
"""

from fastapi import FastAPI, HTTPException, Depends, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Any
import sqlite3
import os
import uuid

SECRET_KEY = os.environ.get("SECRET_KEY", "dora-credit-secret-key-change-me-in-production-2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 30
DB_PATH = os.path.join(os.path.dirname(__file__), "dora_credit.db")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer(auto_error=False)

app = FastAPI(title="DORA CREDIT", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    c = conn.cursor()
    c.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS credits (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            amount REAL NOT NULL,
            rate REAL NOT NULL,
            start_date TEXT NOT NULL,
            status TEXT DEFAULT 'active',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            closed_at TEXT,
            closed_debt REAL,
            deleted INTEGER DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)
    try:
        c.execute("ALTER TABLE credits ADD COLUMN deleted INTEGER DEFAULT 0")
    except Exception:
        pass
    conn.commit()
    conn.close()

init_db()

class RegisterRequest(BaseModel):
    username: str
    password: str

class LoginRequest(BaseModel):
    username: str
    password: str

class CreditItem(BaseModel):
    id: str
    amount: float
    rate: float
    startDate: str = ""
    status: str = "active"
    createdAt: str = ""
    updatedAt: str = ""
    closedAt: Optional[str] = None
    closedDebt: Optional[float] = None
    deleted: bool = False

    class Config:
        extra = "ignore"

class SyncRequest(BaseModel):
    credits: List[Any] = []

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

def create_token(user_id: str, username: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)
    return jwt.encode({"sub": user_id, "username": username, "exp": expire}, SECRET_KEY, algorithm=ALGORITHM)

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    if not credentials:
        raise HTTPException(status_code=401, detail="Не авторизован")
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        username = payload.get("username")
        if not user_id:
            raise HTTPException(status_code=401, detail="Неверный токен")
        return {"id": user_id, "username": username}
    except JWTError:
        raise HTTPException(status_code=401, detail="Неверный или истёкший токен")

def row_to_credit(r):
    return {
        "id": r["id"],
        "amount": r["amount"],
        "rate": r["rate"],
        "startDate": r["start_date"],
        "status": r["status"] or "active",
        "createdAt": r["created_at"],
        "updatedAt": r["updated_at"],
        "closedAt": r["closed_at"],
        "closedDebt": r["closed_debt"],
        "deleted": bool(r["deleted"]) if r["deleted"] is not None else False,
    }

def normalize_credit(raw: dict) -> dict:
    """Приводит любой формат кредита к единому виду"""
    return {
        "id": str(raw.get("id") or uuid.uuid4()),
        "amount": float(raw.get("amount") or 0),
        "rate": float(raw.get("rate") or 0),
        "startDate": raw.get("startDate") or raw.get("start_date") or "",
        "status": raw.get("status") or "active",
        "createdAt": raw.get("createdAt") or raw.get("created_at") or datetime.now(timezone.utc).isoformat(),
        "updatedAt": raw.get("updatedAt") or raw.get("updated_at") or datetime.now(timezone.utc).isoformat(),
        "closedAt": raw.get("closedAt") or raw.get("closed_at"),
        "closedDebt": raw.get("closedDebt") if raw.get("closedDebt") is not None else raw.get("closed_debt"),
        "deleted": bool(raw.get("deleted", False)),
    }

@app.post("/api/register")
def register(data: RegisterRequest):
    username = data.username.strip().lower()
    password = data.password
    if len(username) < 3:
        raise HTTPException(400, "Логин должен быть минимум 3 символа")
    if len(password) < 4:
        raise HTTPException(400, "Пароль должен быть минимум 4 символа")

    conn = get_db()
    c = conn.cursor()
    if c.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone():
        conn.close()
        raise HTTPException(400, "Такой логин уже занят")

    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)",
              (user_id, username, hash_password(password), now))
    conn.commit()
    conn.close()
    return {"token": create_token(user_id, username), "username": username, "user_id": user_id}

@app.post("/api/login")
def login(data: LoginRequest):
    username = data.username.strip().lower()
    conn = get_db()
    user = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    conn.close()
    if not user or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(401, "Неверный логин или пароль")
    return {"token": create_token(user["id"], user["username"]), "username": user["username"], "user_id": user["id"]}

@app.get("/api/me")
def me(user=Depends(get_current_user)):
    return user

@app.get("/api/credits")
def get_credits(user=Depends(get_current_user)):
    conn = get_db()
    rows = conn.execute(
        "SELECT * FROM credits WHERE user_id = ? AND (deleted = 0 OR deleted IS NULL) ORDER BY created_at DESC",
        (user["id"],)
    ).fetchall()
    conn.close()
    return [row_to_credit(r) for r in rows]

@app.post("/api/credits")
def upsert_credit(data: dict, user=Depends(get_current_user)):
    item = normalize_credit(data)
    conn = get_db()
    c = conn.cursor()
    c.execute("""
        INSERT OR REPLACE INTO credits
        (id, user_id, amount, rate, start_date, status, created_at, updated_at, closed_at, closed_debt, deleted)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        item["id"], user["id"], item["amount"], item["rate"], item["startDate"],
        item["status"], item["createdAt"], item["updatedAt"],
        item["closedAt"], item["closedDebt"], 1 if item["deleted"] else 0
    ))
    conn.commit()
    conn.close()
    return {"ok": True, "id": item["id"]}

@app.delete("/api/credits/{credit_id}")
def soft_delete_credit(credit_id: str, user=Depends(get_current_user)):
    conn = get_db()
    c = conn.cursor()
    now = datetime.now(timezone.utc).isoformat()
    c.execute("""
        UPDATE credits SET deleted = 1, updated_at = ?
        WHERE id = ? AND user_id = ?
    """, (now, credit_id, user["id"]))
    conn.commit()
    conn.close()
    return {"ok": True}

@app.post("/api/sync")
async def sync_credits(request: Request, user=Depends(get_current_user)):
    """Двусторонняя синхронизация"""
    try:
        body = await request.json()
        client_credits = body.get("credits") or []
    except Exception:
        client_credits = []

    conn = get_db()
    c = conn.cursor()

    server_rows = c.execute(
        "SELECT * FROM credits WHERE user_id = ?", (user["id"],)
    ).fetchall()
    server_map = {r["id"]: dict(r) for r in server_rows}

    for raw in client_credits:
        try:
            item = normalize_credit(raw if isinstance(raw, dict) else {})
        except Exception:
            continue

        existing = server_map.get(item["id"])
        if not existing:
            c.execute("""
                INSERT INTO credits
                (id, user_id, amount, rate, start_date, status, created_at, updated_at, closed_at, closed_debt, deleted)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                item["id"], user["id"], item["amount"], item["rate"], item["startDate"],
                item["status"], item["createdAt"], item["updatedAt"],
                item["closedAt"], item["closedDebt"], 1 if item["deleted"] else 0
            ))
        else:
            server_updated = existing.get("updated_at") or ""
            client_updated = item["updatedAt"] or ""
            if client_updated >= server_updated:
                c.execute("""
                    UPDATE credits SET
                        amount=?, rate=?, start_date=?, status=?,
                        updated_at=?, closed_at=?, closed_debt=?, deleted=?
                    WHERE id=? AND user_id=?
                """, (
                    item["amount"], item["rate"], item["startDate"], item["status"],
                    item["updatedAt"], item["closedAt"], item["closedDebt"],
                    1 if item["deleted"] else 0,
                    item["id"], user["id"]
                ))

    conn.commit()

    rows = c.execute(
        "SELECT * FROM credits WHERE user_id = ? AND (deleted = 0 OR deleted IS NULL) ORDER BY created_at DESC",
        (user["id"],)
    ).fetchall()
    conn.close()
    return {"credits": [row_to_credit(r) for r in rows]}

# Статика
STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

@app.get("/")
async def root():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))

@app.get("/{file_path:path}")
async def serve_static(file_path: str):
    # Не перехватываем API
    if file_path.startswith("api/"):
        raise HTTPException(404)
    full_path = os.path.join(STATIC_DIR, file_path)
    if os.path.isfile(full_path):
        return FileResponse(full_path)
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("app:app", host="0.0.0.0", port=port, reload=False)

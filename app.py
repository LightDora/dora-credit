"""
DORA CREDIT ♡ — Сервер (Этап 5)
Авторизация + серверная база данных SQLite
"""

from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta, timezone
import sqlite3
import os
import uuid

# ====================== НАСТРОЙКИ ======================
SECRET_KEY = os.environ.get("SECRET_KEY", "dora-credit-secret-key-change-me-in-production-2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 30
DB_PATH = os.path.join(os.path.dirname(__file__), "dora_credit.db")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer(auto_error=False)

app = FastAPI(title="DORA CREDIT", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ====================== БАЗА ДАННЫХ ======================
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
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)
    conn.commit()
    conn.close()

init_db()

# ====================== МОДЕЛИ ======================
class RegisterRequest(BaseModel):
    username: str
    password: str

class LoginRequest(BaseModel):
    username: str
    password: str

class CreditCreate(BaseModel):
    id: str | None = None
    amount: float
    rate: float
    startDate: str
    status: str = "active"
    createdAt: str | None = None
    updatedAt: str | None = None
    closedAt: str | None = None
    closedDebt: float | None = None

class CreditUpdate(BaseModel):
    status: str | None = None
    closedAt: str | None = None
    closedDebt: float | None = None
    updatedAt: str | None = None

# ====================== АВТОРИЗАЦИЯ ======================
def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

def create_token(user_id: str, username: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)
    payload = {"sub": user_id, "username": username, "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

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

# ====================== API: АВТОРИЗАЦИЯ ======================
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
    existing = c.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
    if existing:
        conn.close()
        raise HTTPException(400, "Такой логин уже занят")

    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    c.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)",
        (user_id, username, hash_password(password), now)
    )
    conn.commit()
    conn.close()

    token = create_token(user_id, username)
    return {"token": token, "username": username, "user_id": user_id}


@app.post("/api/login")
def login(data: LoginRequest):
    username = data.username.strip().lower()
    password = data.password

    conn = get_db()
    c = conn.cursor()
    user = c.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    conn.close()

    if not user or not verify_password(password, user["password_hash"]):
        raise HTTPException(401, "Неверный логин или пароль")

    token = create_token(user["id"], user["username"])
    return {"token": token, "username": user["username"], "user_id": user["id"]}


@app.get("/api/me")
def me(user=Depends(get_current_user)):
    return user

# ====================== API: КРЕДИТЫ ======================
@app.get("/api/credits")
def get_credits(user=Depends(get_current_user)):
    conn = get_db()
    c = conn.cursor()
    rows = c.execute(
        "SELECT * FROM credits WHERE user_id = ? ORDER BY created_at DESC",
        (user["id"],)
    ).fetchall()
    conn.close()

    result = []
    for r in rows:
        result.append({
            "id": r["id"],
            "amount": r["amount"],
            "rate": r["rate"],
            "startDate": r["start_date"],
            "status": r["status"],
            "createdAt": r["created_at"],
            "updatedAt": r["updated_at"],
            "closedAt": r["closed_at"],
            "closedDebt": r["closed_debt"],
        })
    return result


@app.post("/api/credits")
def create_credit(data: CreditCreate, user=Depends(get_current_user)):
    credit_id = data.id or str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()

    conn = get_db()
    c = conn.cursor()
    c.execute("""
        INSERT OR REPLACE INTO credits
        (id, user_id, amount, rate, start_date, status, created_at, updated_at, closed_at, closed_debt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        credit_id,
        user["id"],
        data.amount,
        data.rate,
        data.startDate,
        data.status or "active",
        data.createdAt or now,
        data.updatedAt or now,
        data.closedAt,
        data.closedDebt,
    ))
    conn.commit()
    conn.close()
    return {"id": credit_id, "ok": True}


@app.put("/api/credits/{credit_id}")
def update_credit(credit_id: str, data: CreditUpdate, user=Depends(get_current_user)):
    conn = get_db()
    c = conn.cursor()
    existing = c.execute(
        "SELECT * FROM credits WHERE id = ? AND user_id = ?",
        (credit_id, user["id"])
    ).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(404, "Кредит не найден")

    now = datetime.now(timezone.utc).isoformat()
    status_val = data.status if data.status else existing["status"]
    closed_at = data.closedAt if data.closedAt is not None else existing["closed_at"]
    closed_debt = data.closedDebt if data.closedDebt is not None else existing["closed_debt"]

    c.execute("""
        UPDATE credits SET status=?, closed_at=?, closed_debt=?, updated_at=?
        WHERE id=? AND user_id=?
    """, (status_val, closed_at, closed_debt, now, credit_id, user["id"]))
    conn.commit()
    conn.close()
    return {"ok": True}


@app.delete("/api/credits/{credit_id}")
def delete_credit(credit_id: str, user=Depends(get_current_user)):
    conn = get_db()
    c = conn.cursor()
    c.execute("DELETE FROM credits WHERE id = ? AND user_id = ?", (credit_id, user["id"]))
    deleted = c.rowcount
    conn.commit()
    conn.close()
    if not deleted:
        raise HTTPException(404, "Кредит не найден")
    return {"ok": True}

# ====================== СТАТИКА ======================
STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

@app.get("/")
async def root():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))

@app.get("/{file_path:path}")
async def serve_static(file_path: str):
    full_path = os.path.join(STATIC_DIR, file_path)
    if os.path.isfile(full_path):
        return FileResponse(full_path)
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("app:app", host="0.0.0.0", port=port, reload=False)

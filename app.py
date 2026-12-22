"""
DORA CREDIT ♡ — Сервер (Этап 1)
Пока просто раздаёт статические файлы.
На следующих этапах здесь появится API синхронизации и авторизация.
"""

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os

app = FastAPI(title="DORA CREDIT", version="1.0")

# Путь к статике
STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")

# Раздаём всю папку static
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

@app.get("/")
async def root():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))

# Чтобы PWA и service worker работали корректно с корня
@app.get("/{file_path:path}")
async def serve_static(file_path: str):
    full_path = os.path.join(STATIC_DIR, file_path)
    if os.path.isfile(full_path):
        return FileResponse(full_path)
    # fallback на index.html для SPA-поведения
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("app:app", host="0.0.0.0", port=port, reload=False)

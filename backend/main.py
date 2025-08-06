# backend/main.py

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import sys
import os

# 確保所有 router 都被正確匯入
from api.user import router as user_router
from api.login import router as login_router
from api.patient import router as patient_router
from api.icd import router as icd_router
from api.chat import router as chat_router 
from api.voice_api import router as voice_api_router
from api.his_integration import router as his_router
from api.template import router as template_router 

app = FastAPI()

# 允許您的前端來源
origins = [
    "http://localhost:3001",
    "http://10.28.141.12:3001",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- 路由註冊 ---
app.include_router(login_router, prefix="/auth", tags=["Authentication"])
app.include_router(user_router, prefix="/auth", tags=["Users"]) # 修正 tags
app.include_router(patient_router, prefix="/api", tags=["Patient"])
app.include_router(icd_router, prefix="/api/icd", tags=["ICD"])
app.include_router(chat_router, prefix="/api/chat", tags=["Chat"])
app.include_router(voice_api_router, prefix="/api/voice", tags=["Voice"])
app.include_router(template_router, prefix="/api", tags=["Template"]) 

# ====================================================================
# 【新增】診斷用程式碼
# ====================================================================
# 我們在這裡明確地掛載 HIS 路由，並加上一個 print 語句
# 如果伺服器重啟時您看到了這條訊息，就代表最新的程式碼被執行了
try:
    app.include_router(his_router, prefix="/api/his", tags=["HIS Integration"])
    print("\n[診斷資訊] >>> HIS 整合路由 (/api/his) 已成功掛載！ <<<\n")
except Exception as e:
    print(f"\n[診斷資訊] >>> 掛載 HIS 整合路由時發生錯誤: {e} <<<\n")
# ====================================================================


# 根目錄的測試端點
@app.get("/")
def read_root():
    return {"status": "ok", "message": "Phison Doctor Backend is running"}



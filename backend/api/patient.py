# backend/api/patient.py (修改後完整版)

from fastapi import APIRouter, HTTPException, Depends, status
from pydantic import BaseModel
import os
import json
from typing import List, Dict, Any
import httpx # 引入 httpx 用於非同步 API 請求

from .custom_template import get_current_username, load_llm_config

# --- Pydantic 模型 ---
class PatientUpdate(BaseModel):
    Subjective: str | None = None
    Objective: str | None = None
    Assessment: List[Dict[str, Any]] | None = None

# --- 路由器與路徑設定 ---
router = APIRouter()
BASE_DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'data'))

# --- 輔助函式：回傳資料給 HIS ---
async def send_data_to_his(opd_data: Dict[str, Any]):
    """
    讀取設定檔中的 HIS URL，並將 OPD 資料 POST 回去。
    """
    try:
        config = load_llm_config()
        his_url = config.get("his_api_url") # 從 config.json 讀取 HIS 的 URL
        if not his_url:
            print("[WARNING] config.json 中未設定 his_api_url，略過回傳 HIS。")
            return

        # 使用 httpx 進行非同步 POST 請求
        async with httpx.AsyncClient(timeout=10.0) as client:
            # 假設 HIS 的端點是 URL/Subjective, URL/Objective 等
            # 這裡我們用一個假設的端點 /api/his/update_opd
            # 請根據 HIS 實際 API 調整
            response = await client.post(his_url, json=opd_data)
            response.raise_for_status() # 如果狀態碼不是 2xx，則會拋出異常
            print(f"成功將資料回傳至 HIS: {response.status_code}")
            print(f"HIS 回應: {response.json()}")

    except httpx.HTTPStatusError as e:
        print(f"[ERROR] 回傳資料至 HIS 失敗 (HTTP Status Error): {e.response.status_code} - {e.response.text}")
        # 這裡可以加入重試或錯誤記錄邏輯
    except httpx.RequestError as e:
        print(f"[ERROR] 無法連線至 HIS 系統: {e.request.url} - {e}")
    except Exception as e:
        print(f"[ERROR] 回傳資料至 HIS 時發生未知錯誤: {e}")


# --- API 端點 ---
@router.get("/patients")
async def get_current_patient_data(current_username: str = Depends(get_current_username)):
    user_opd_file = os.path.join(BASE_DATA_DIR, current_username, "OPD.json")
    if not os.path.exists(user_opd_file):
        raise HTTPException(status_code=404, detail="找不到目前使用者的 OPD 資料")
    
    with open(user_opd_file, 'r', encoding='utf-8') as f:
        opd_data = json.load(f)
    
    # API 只需回傳一個病患，所以用列表包起來
    return [opd_data]


@router.get("/patients/history")
async def get_patient_history(current_username: str = Depends(get_current_username)):
    user_history_file = os.path.join(BASE_DATA_DIR, current_username, "history.json")
    if not os.path.exists(user_history_file):
        return [] # 如果沒有歷史紀錄，回傳空列表
    
    with open(user_history_file, 'r', encoding='utf-8') as f:
        return json.load(f)


@router.put("/patients/{chtno}")
async def update_patient(chtno: str, data: PatientUpdate, current_username: str = Depends(get_current_username)):
    user_opd_file = os.path.join(BASE_DATA_DIR, current_username, "OPD.json")
    if not os.path.exists(user_opd_file):
        raise HTTPException(status_code=404, detail=f"找不到病患 {chtno} 的 OPD 資料")

    # 1. 讀取現有資料
    with open(user_opd_file, 'r', encoding='utf-8') as f:
        opd_data = json.load(f)

    # 2. 更新資料
    update_data = data.dict(exclude_unset=True) # 只獲取前端有傳送的欄位
    opd_data.update(update_data)

    # 3. 儲存回本地 OPD.json
    with open(user_opd_file, 'w', encoding='utf-8') as f:
        json.dump(opd_data, f, ensure_ascii=False, indent=2)

    # 4. 【新增】將更新後的完整資料回傳給 HIS
    await send_data_to_his(opd_data)

    return {"status": "success", "message": f"病患 {chtno} 資料已更新並嘗試回傳至 HIS。"}

# backend/api/his_integration.py (完整)

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
import os
import json
import re

# --- Pydantic 模型定義 (完全匹配 HIS 提供的 JSON 結構) ---

class TodayRegistration(BaseModel):
    pno: str
    caseNo: str
    dept: str
    dr: str
    schDate: str

class LastVisitAssessment(BaseModel):
    icd: str
    icdName: str

class LastVisit(BaseModel):
    pno: str
    name: str
    caseNo: str
    schDate: str
    exeDept: str
    exeDr: str
    subjective: str
    objective: str
    assessment: List[LastVisitAssessment]

class PatientSummary(BaseModel):
    sex: str
    age: str
    height: Optional[str] = None
    weight: Optional[str] = None
    identity: Optional[str] = None
    note: Optional[str] = None
    class Config:
        extra = "allow"

class AiData(BaseModel):
    subjective: str
    objective: str
    assessment: List[Any]

class HistoryLab(BaseModel):
    RDATE: Optional[str] = None
    TypeDesc: Optional[str] = None
    TEXT: Optional[str] = None
    class Config:
        extra = "allow"

class HisPatientData(BaseModel):
    todayRegistration: TodayRegistration
    lastVisit: LastVisit
    patientSummary: PatientSummary
    ai: AiData
    historyLabs: List[HistoryLab]

# --- Pydantic 模型用於回傳給 HIS 的資料結構 ---
class HisPatientDataResponse(BaseModel):
    todayRegistration: Optional[TodayRegistration] = None
    lastVisit: Optional[LastVisit] = None
    patientSummary: Optional[PatientSummary] = None
    ai: Optional[AiData] = None
    historyLabs: Optional[List[HistoryLab]] = None

# --- 路由器與路徑設定 ---
router = APIRouter()
BASE_DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'data'))

# --- 修改後的 POST API 端點 ---
@router.post("/patient_data/{doctor_id}", status_code=status.HTTP_201_CREATED)
async def receive_patient_data_from_his(doctor_id: str, data: HisPatientData):
    """
    接收來自 HIS 的完整病患資料，拆分、轉換並存入指定醫師的資料夾。
    doctor_id 直接從 URL 路徑中取得。
    """
    user_folder = os.path.join(BASE_DATA_DIR, doctor_id)
    
    if not os.path.isdir(user_folder):
        os.makedirs(user_folder, exist_ok=True)

    opd_file_path = os.path.join(user_folder, "OPD.json")
    history_file_path = os.path.join(user_folder, "history.json")
    
    try:
        # --- 1. 組合與轉換資料，生成 OPD.json 的內容 ---
        opd_content_to_save = {
            "CHTNO": data.todayRegistration.pno,
            "NAME": data.lastVisit.name,
            "caseno": data.todayRegistration.caseNo,
            "SCHDATE": data.todayRegistration.schDate,
            "EXEDEPT": data.todayRegistration.dept,
            "EXEDR": data.todayRegistration.dr,
            
            "Subjective": data.ai.subjective if data.ai.subjective and "尚無" not in data.ai.subjective else data.lastVisit.subjective,
            "Objective": data.ai.objective if data.ai.objective and "尚無" not in data.ai.objective else data.lastVisit.objective,
            "Assessment": data.ai.assessment if data.ai.assessment else [
                {"ICDX": item.icd, "ICDX_NAME": item.icdName} 
                for item in data.lastVisit.assessment
            ],
            
            "AGE": int(re.search(r'\d+', data.patientSummary.age).group()) if data.patientSummary.age and re.search(r'\d+', data.patientSummary.age) else None,
            "GENDER": data.patientSummary.sex,
            "HEIGHT": float(data.patientSummary.height) if data.patientSummary.height else None,
            "WEIGHT": float(data.patientSummary.weight) if data.patientSummary.weight else None,
            "IDENTITY": data.patientSummary.identity,
            "NOTE": data.patientSummary.note,
            "PULSE": getattr(data.patientSummary, 'pulse', None),
            "BP": f"{getattr(data.patientSummary, 'sbp', '')}/{getattr(data.patientSummary, 'dbp', '')}" if hasattr(data.patientSummary, 'sbp') else None,
            "ALLERGY": None
        }

        with open(opd_file_path, 'w', encoding='utf-8') as f:
            json.dump(opd_content_to_save, f, ensure_ascii=False, indent=2)
            
        history_content_to_save = [item.dict() for item in data.historyLabs]
        with open(history_file_path, 'w', encoding='utf-8') as f:
            json.dump(history_content_to_save, f, ensure_ascii=False, indent=2)

        return {
            "status": "success", 
            "message": f"Patient data for CHTNO {data.todayRegistration.pno} has been processed and saved for doctor {doctor_id}."
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"處理 HIS 資料時發生錯誤: {str(e)}")


# --- GET API 端點 ---
@router.get("/patient_data/{doctor_id}")
async def get_patient_data_for_his(doctor_id: str):
    """
    讓 HIS 系統以 GET 方式取回已處理的病患資料。
    """
    user_folder = os.path.join(BASE_DATA_DIR, doctor_id)
    opd_file_path = os.path.join(user_folder, "OPD.json")
    
    if not os.path.exists(opd_file_path):
        raise HTTPException(status_code=404, detail="找不到對應的病患資料檔案")
    
    try:
        with open(opd_file_path, 'r', encoding='utf-8') as f:
            opd_data = json.load(f)
        
        ai_data_to_send = AiData(
            subjective=opd_data.get("Subjective", ""),
            objective=opd_data.get("Objective", ""),
            assessment=opd_data.get("Assessment", [])
        )
        
        response_data = HisPatientDataResponse(
            ai=ai_data_to_send,
        )
        
        return response_data
    
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"讀取或轉換 OPD 資料時發生錯誤: {str(e)}")

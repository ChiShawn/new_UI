# backend/api/chat.py (最終分離版)

import os
import json
import httpx
import re
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
import traceback 

from .custom_template import get_current_username, get_auth_token, load_llm_config

router = APIRouter()
DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data")

class GenerateRequest(BaseModel):
    type: str
    subjective: str
    objective: str

def should_remove_line(line: str) -> bool:
    # 您的精密後處理函式，保持不變
    original_line_stripped = line.strip()
    if not original_line_stripped: return True
    template_headers = [
        r'Chief Complaint:\s*', r'History of Present Illness:\s*', r'Past Medical History:\s*', r'Surgical History:\s*', r'Family History:\s*',
        r'Medication History:\s*', r'Allergy History:\s*', r'Social History:\s*', r'Sexual/Reproductive History:\s*', r'Review of Systems:\s*',
        r'Vital Signs:\s*', r'General Appearance:\s*', r'Physical Examination:\s*', r'Diagnostic Test Results:\s*', r'Imaging or Instrumentation Findings:\s*',
        r'Procedure Done:\s*', r'Others:\s*', r'Infertility for:\s*', r'Try to pregnancy:\s*', r'For prenatal care:\s*', r'Sono for:\s*',
        r'Data from patient statement:\s*', r'Post-partum check:\s*', r'Married:\s*', r'Sex:\s*', r'Birth control:\s*', r'LMP:\s*',
        r'MC:\s*', r'Dysmenorrhea:\s*', r'Menorrhagia:\s*', r'Pap smear:\s*', r'Systemic disease:\s*', r'Allergy:\s*', r'Occupation:\s*',
        r'PH:\s*', r'OP:\s*', r'Tumor size:\s*', r'Tumor invasion:\s*', r'refer from:\s*', r'lower abdominal pain:\s*', r'Previous OP Hx:\s*',
        r'Family history:\s*', r'Height:\s*', r'Weight:\s*', r'V:\s*', r'BMI:\s*', r'CM:\s*', r'AVF:\s*', r'Free:\s*', r'Speculum:\s*',
        r'Lifting pain:\s*', r'Motion tenderness:\s*', r'Adnexa:\s*', r'X:\s*', r'Smooth:\s*', r'Uterus:\s*', r'Not enlarged:\s*',
        r'PV:\s*', r'Bilateral:\s*', r'FHB:\s*', r'BP:\s*', r'PR:\s*', r'CX:\s*', r'corpus:\s*', r'adenomyosis:\s*', r'ET:\s*',
        r'Rt adnexa:\s*', r'Lt adnexa:\s*', r'C-D-s fluid:\s*', r'V&V:\s*', r'Cervix:\s*', r'Ulterus:\s*', r'tenderness:\s*',
        r'AMH:\s*', r'TSH:\s*', r'PRL:\s*', r'^\s*\d+\.\s*', r'\bGravida\s*\d+\s*Para\s*\d+\b.*?(Vaginal Delivery\s*\[.*?\]\/Cesarean Section\s*\[.*?\])?',
    ]
    meaningless_content_patterns = [ r'^\s*\[\s*\]\s*$', r'^\s*\[\s*no\s*data\s*\]\s*$', r'^\s*\[\s*0\s*\]\s*$', r'^\s*no\s*data\s*$', r'^\s*0\s*$', r'^\s*none\s*$', r'^\s*N\/A\s*$', r'^\s*[\(\):,;\-\+\*\/\[\]\s]*$', r'^\s*-\s*$', r'^\s*\*\s*$', ]
    for header_pattern in sorted(template_headers, key=len, reverse=True):
        match = re.match(r'^\s*(?:' + header_pattern + r')(.*?)$', original_line_stripped, re.IGNORECASE)
        if match:
            content_after_header = (match.group(1) or "").strip()
            if not content_after_header or any(re.fullmatch(p, content_after_header, re.IGNORECASE) for p in meaningless_content_patterns): return True
            else: return False
    if any(re.fullmatch(p, original_line_stripped, re.IGNORECASE) for p in meaningless_content_patterns): return True
    return False

@router.post("/generate") 
async def handle_generate(
    req: GenerateRequest,
    current_user: str = Depends(get_current_username)
):
    config = load_llm_config()
    llm_api_url = config.get("openai_api_base")
    llm_model = config.get("llm_model")
    if not llm_api_url or not llm_model:
        raise HTTPException(status_code=500, detail="LLM 設定不完整")

    messages = []
    
    DEFAULT_SUBJECTIVE_TEMPLATE = "Chief Complaint: []\nHistory of Present Illness: []\nPast Medical History: []\nAllergy History: []"
    DEFAULT_OBJECTIVE_TEMPLATE = "Vital Signs: []\nGeneral Appearance: []\nPhysical Examination: []\nDiagnostic Test Results: []"
    ENGLISH_OUTPUT_RULE = "\n- **所有輸出內容，包括標題和填充內容，都必須嚴格使用英文。**"

    if req.type == 'FillTemplate':
        template_file_path = os.path.join(DATA_DIR, current_user, "subjective_question.txt")
        system_prompt = (
            "你是一位專業的醫療紀錄助理。你的任務是根據病患的主訴內容，詳細且有條理地填充到提供的「病歷模板」中。\n"
            "規則：\n"
            "- 根據「參考數據」來填充模板中的所有方括號`[]`。\n"
            "- 絕不捏造「參考數據」中未提及的資訊。\n"
            "- 如果資訊不足，請在對應的方括號`[]`中填寫「N/A」或保持空白。\n"
            "- 你的輸出只能是填充好的模板全文，不要包含任何前言、結語或解釋。" + ENGLISH_OUTPUT_RULE
        )
        messages.append({"role": "system", "content": system_prompt})
        try:
            with open(template_file_path, "r", encoding="utf-8") as f:
                template_to_use = f.read()
        except FileNotFoundError:
            template_to_use = DEFAULT_SUBJECTIVE_TEMPLATE
        
        # Subjective 生成只參考 req.subjective
        #user_content = f"請根據以下參考數據，填充下面的病歷模板：\n\n--- 病歷模板 ---\n{template_to_use}\n\n--- 參考數據 ---\n{req.subjective}"
        user_content = f"請根據以下參考數據，填充下面的病歷模板：\n\n{template_to_use}\n\n{req.subjective}"
        messages.append({"role": "user", "content": user_content})

    elif req.type == 'SOAP':
        template_file_path = os.path.join(DATA_DIR, current_user, "objective_question.txt")
        system_prompt = (
            "你是一位專業的醫療紀錄助理。你的任務是根據已有的客觀數據(Objective raw data)，將客觀發現整理並填充到提供的「病歷模板」中。\n"
            "規則：\n"
            "- 只根據「參考數據」來填充模板中的方括號`[]`。\n"
            #"- 如果資訊不足，請在對應的方括號`[]`中填寫「N/A」或保持空白。\n"
            "- 如果資訊不足，請不要顯示該項。\n"
            "- 你的輸出只能是填充好的模板全文，不要包含任何前言、結語或解釋。" + ENGLISH_OUTPUT_RULE
        )
        messages.append({"role": "system", "content": system_prompt})
        try:
            with open(template_file_path, "r", encoding="utf-8") as f:
                template_to_use = f.read()
        except FileNotFoundError:
            template_to_use = DEFAULT_OBJECTIVE_TEMPLATE
            
        # --- 核心修正 ---
        # Objective 的生成現在只參考 req.objective，不再傳入 S 的資訊
        user_content = f"請根據以下參考數據，填充下面的病歷模板：\n\n--- 病歷模板 ---\n{template_to_use}\n\n--- 參考數據 ---\n{req.objective}"
        messages.append({"role": "user", "content": user_content})

    else:
        raise HTTPException(status_code=400, detail="無效的生成類型")

    try:
        auth_token = await get_auth_token()
        payload = {"model": llm_model, "messages": messages, "max_tokens": 1536, "temperature": 0.2} 
        headers = {"Authorization": f"Bearer {auth_token}", "Content-Type": "application/json"}

        async with httpx.AsyncClient(timeout=120.0) as client:
             llm_response = await client.post(llm_api_url, json=payload, headers=headers)

        if llm_response.status_code == 401:
            from .custom_template import auth_token_cache
            auth_token_cache["token"] = None
            auth_token = await get_auth_token()
            headers["Authorization"] = f"Bearer {auth_token}"
            async with httpx.AsyncClient(timeout=120.0) as client:
                llm_response = await client.post(llm_api_url, json=payload, headers=headers)

        llm_response.raise_for_status()
        response_data = llm_response.json()
        ai_message = response_data["choices"][0]["message"]["content"]

        processed_lines = [line for line in ai_message.splitlines() if not should_remove_line(line)]
        final_generated_text = "\n".join(processed_lines).strip()
        
        return {"generated_text": final_generated_text}

    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=500, detail=f"LLM 服務回應錯誤: {e.response.status_code} - {e.response.text}")
    except Exception as e:
        print(f"詳細錯誤堆棧：\n{traceback.format_exc()}") 
        raise HTTPException(status_code=500, detail=f"與 LLM 模型溝通時發生未知錯誤: {e}")

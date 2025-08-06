# backend/api/icd.py (已優化為智慧加權推論邏輯)

import os
import json
import httpx
import re
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Optional, Dict
import csv
import sys

# --- RAG 相關導入 ---
try:
    from langchain_community.vectorstores import FAISS
    from langchain_huggingface import HuggingFaceEmbeddings
    from langchain_core.documents import Document
except ImportError:
    print("關鍵錯誤: 未能導入 langchain 或 faiss-cpu。RAG 功能將無法使用。")
    print("請運行: pip install faiss-cpu langchain-community langchain-core langchain-huggingface sentence-transformers")
    FAISS = None
    HuggingFaceEmbeddings = None
    Document = None

from .custom_template import get_current_username, get_auth_token, load_llm_config

router = APIRouter()

# --- 全局變數與路徑設定 ---
try:
    MAIN_FILE_PATH = os.path.abspath(sys.modules['main'].__file__)
    PROJECT_ROOT = os.path.dirname(os.path.dirname(MAIN_FILE_PATH))
    ICDX_CSV_PATH = os.path.join(PROJECT_ROOT, "frontend", "public", "ICDX.csv")
except KeyError:
    PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ICDX_CSV_PATH = os.path.join(PROJECT_ROOT, "frontend", "public", "ICDX.csv")

vector_store: Optional[FAISS] = None
embeddings_model: Optional[HuggingFaceEmbeddings] = None
EMBEDDING_MODEL_NAME = "BAAI/bge-small-zh-v1.5"

# --- Pydantic 資料模型 ---
class ICDInferRequest(BaseModel):
    text: str

class ICDResponse(BaseModel):
    code: str
    name: str

# --- 向量資料庫建立函式 ---
def load_and_build_vector_store():
    global vector_store, embeddings_model
    if vector_store:
        print("INFO: ICD 向量資料庫已存在，跳過重建。")
        return
    if not all([FAISS, HuggingFaceEmbeddings, Document]):
        print("ERROR: RAG 相關套件未成功導入，無法建立向量資料庫。")
        return
    print("INFO: 正在初始化 ICD 向量資料庫...")
    if not os.path.exists(ICDX_CSV_PATH):
        print(f"CRITICAL ERROR: ICDX.csv 檔案未找到: {ICDX_CSV_PATH}")
        return
    try:
        with open(ICDX_CSV_PATH, "r", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            icd_data = [row for row in reader]
        documents = []
        for row in icd_data:
            code = row.get('Icdx', '').strip()
            ename = row.get('Ename', '').strip()
            cname = row.get('Cname', '').strip()
            if code:
                content = f"{cname} {ename}"
                metadata = {"code": code, "cname": cname, "ename": ename}
                documents.append(Document(page_content=content, metadata=metadata))
        print(f"INFO: 已從 CSV 載入 {len(documents)} 筆 ICD-10 記錄。")
        print(f"INFO: 正在載入嵌入模型: {EMBEDDING_MODEL_NAME}...")
        embeddings_model = HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL_NAME)
        print("INFO: 嵌入模型載入成功。")
        print("INFO: 正在建立 FAISS 向量索引，請稍候...")
        vector_store = FAISS.from_documents(documents, embeddings_model)
        print("SUCCESS: FAISS 向量資料庫已成功建立於記憶體中！")
    except Exception as e:
        print(f"CRITICAL ERROR: 建立 ICD 向量資料庫時發生錯誤: {e}")
        vector_store = None

@router.on_event("startup")
async def startup_event():
    load_and_build_vector_store()

# ====================================================================
# 【已修改】輔助函式：提取並加權關鍵臨床資訊
# ====================================================================
def extract_and_weight_clinical_info(text: str) -> str:
    """
    從結構化的病歷文字中，提取多個關鍵臨床資訊，並給予 Chief Complaint 更高的權重。
    """
    # 定義要提取的欄位和它們的中文名稱
    fields_to_extract = {
        "Chief Complaint": "主訴",
        "History of Present Illness": "現病史",
        "Past Medical History": "過去病史",
        "Physical Examination": "理學檢查",
        "Family history": "家族史",
        "Subjective": "主觀描述",
        "Objective": "客觀檢查"
    }
    
    extracted_info = []
    chief_complaint = ""

    # 遍歷所有定義的欄位，嘗試提取內容
    for field_en, field_zh in fields_to_extract.items():
        # 使用正規表達式尋找欄位內容，模式: "Field Name: [content]" 或 "Field Name: content"
        pattern = rf"{re.escape(field_en)}: \[?([\s\S]*?)\]?(?=\n[A-Z][a-zA-Z\s]+:|$)"
        match = re.search(pattern, text, re.IGNORECASE)
        
        if match:
            content = match.group(1).strip()
            # 過濾掉無意義的內容
            if content.lower() not in ['n/a', 'na', '']:
                if field_en == "Chief Complaint":
                    chief_complaint = content
                else:
                    extracted_info.append(f"{field_zh}: {content}")

    # 組合最終的臨床文本
    final_text_parts = []
    
    # 【權重策略】將最重要的 Chief Complaint 內容重複三次，以強化其重要性
    if chief_complaint:
        final_text_parts.append(f"主要症狀: {chief_complaint}")
        final_text_parts.append(f"主要症狀: {chief_complaint}")
        final_text_parts.append(f"主要症狀: {chief_complaint}")

    # 附加其他提取到的資訊
    if extracted_info:
        final_text_parts.extend(extracted_info)

    # 如果什麼都沒提取到（例如自由格式文本），則回傳原始文本
    if not final_text_parts:
        return text

    return "\n".join(final_text_parts)

def filter_redundant_icd_codes(codes: List[ICDResponse]) -> List[ICDResponse]:
    normalized_codes = {c.code.replace('.', ''): c for c in codes}
    codes_to_remove = set()
    for code_str in normalized_codes:
        for other_code_str in normalized_codes:
            if other_code_str.startswith(code_str) and len(other_code_str) > len(code_str):
                codes_to_remove.add(code_str)
                break
    final_list = [c for c in codes if c.code.replace('.', '') not in codes_to_remove]
    return final_list

@router.post("/infer", response_model=List[ICDResponse])
async def infer_icd_codes_with_rag(
    req: ICDInferRequest,
    current_user: str = Depends(get_current_username)
):
    if not vector_store:
        raise HTTPException(status_code=503, detail="ICD 知識庫服務尚未準備就緒。")

    config = load_llm_config()
    llm_api_url = config.get("openai_api_base")
    llm_model = config.get("llm_model")
    if not llm_api_url or not llm_model:
        raise HTTPException(status_code=500, detail="LLM 設定不完整。")

    # 【修改】使用新的加權函式來提取關鍵資訊
    clinical_text = extract_and_weight_clinical_info(req.text)
    print(f"INFO: 提取並加權後的臨床資訊: '{clinical_text}'")

    try:
        retrieved_docs = vector_store.similarity_search(clinical_text, k=20)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"向量檢索失敗: {e}")

    candidate_list_str = ""
    if retrieved_docs:
        candidate_list_str = "\n\n[候選診斷碼列表]\n"
        for i, doc in enumerate(retrieved_docs):
            code = doc.metadata.get('code')
            name = doc.metadata.get('cname') or doc.metadata.get('ename')
            candidate_list_str += f"{i+1}. {code} - {name}\n"
    
    prompt = (
        "你是一位頂尖的醫療診斷編碼專家，你的任務是從提供的「候選診斷碼列表」中，根據「病歷內容」，挑選出最符合的 3 到 5 個診斷碼。\n\n"
        "--- 病歷內容 ---\n"
        f"{clinical_text}\n\n"
        f"{candidate_list_str}"
        "--- 指令 ---\n"
        "1. 請仔細閱讀病歷內容，特別是重複出現的「主要症狀」。\n"
        "2. 根據你的專業知識，從上面的「候選診斷碼列表」中，選擇最恰當的 3 到 5 個診斷碼。\n"
        "3. 你的回覆必須是，也只能是一個 JSON 格式的陣列，陣列中每個物件應包含 \"code\" 和 \"name\" 兩個鍵。例如：[{\"code\": \"N97.9\", \"name\": \"Female infertility, unspecified\"}]。\n"
        "4. **絕對不要**自己創造不在候選列表中的診斷碼，也**絕對不要**回傳任何 JSON 陣列以外的文字或解釋。"
    )

    try:
        auth_token = await get_auth_token()
        payload = { "model": llm_model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 256, "temperature": 0.1, "response_format": {"type": "json_object"} }
        headers = {"Authorization": f"Bearer {auth_token}", "Content-Type": "application/json"}

        async with httpx.AsyncClient(timeout=60.0) as client:
            llm_response = await client.post(llm_api_url, json=payload, headers=headers)
        
        llm_response.raise_for_status()
        response_data = llm_response.json()
        ai_message = response_data["choices"][0]["message"]["content"]
        
        parsed_list = json.loads(ai_message)
        validated_list = [ICDResponse(**item) for item in parsed_list]

        final_filtered_list = filter_redundant_icd_codes(validated_list)
        
        print(f"INFO: 成功推論出 {len(final_filtered_list)} 個過濾後的 ICD-10 碼。")
        return final_filtered_list

    except json.JSONDecodeError:
        raise HTTPException(status_code=500, detail=f"AI 回應的 JSON 格式錯誤。原始回應: {ai_message}")
    except httpx.RequestError as e:
        raise HTTPException(status_code=503, detail=f"無法連線至 AI 模型服務: {e}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"與 AI 模型溝通時發生未知錯誤: {e}")


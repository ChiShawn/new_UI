# models/chtno_patient_model.py
from pydantic import BaseModel
from typing import List, Optional, Dict, Any

# ObjectiveDetail 模型被移除，因為不再需要將其儲存在 OPD.json 中

class ChtnoICDXAssessment(BaseModel):
    ICDX: str
    ICDX_NAME: str

class ChtnoPatient(BaseModel):
    CHTNO: str
    NAME: str
    caseno: Optional[str] = None
    SCHDATE: Optional[str] = None
    EXEDEPT: Optional[str] = None
    EXEDR: Optional[str] = None
    Subjective: Optional[str] = ""
    Objective: Optional[str] = ""
    Assessment: List[ChtnoICDXAssessment] = []
    # ObjectiveDetails 欄位已移除
    AGE: Optional[int] = None
    GENDER: Optional[str] = None
    HEIGHT: Optional[float] = None
    WEIGHT: Optional[float] = None
    PULSE: Optional[int] = None
    BP: Optional[str] = None
    ALLERGY: Optional[str] = None
    IDENTITY: Optional[str] = None
    NOTE: Optional[str] = None

    @classmethod
    def from_opd_data(cls, opd_data: Dict[str, Any]) -> "ChtnoPatient":
        # 僅從 OPD.json 中直接轉換欄位，不做任何額外推導或產生
        return cls(
            CHTNO=opd_data.get("CHTNO", ""),
            NAME=opd_data.get("NAME", ""),
            caseno=opd_data.get("caseno"),
            SCHDATE=opd_data.get("SCHDATE"),
            EXEDEPT=opd_data.get("EXEDEPT"),
            EXEDR=opd_data.get("EXEDR"),
            Subjective=opd_data.get("Subjective", ""),
            Objective=opd_data.get("Objective", ""),
            Assessment=[ChtnoICDXAssessment(**a) for a in opd_data.get("Assessment", [])],
            # ObjectiveDetails 欄位已移除，所以這裡也不會處理
            AGE=opd_data.get("AGE"),
            GENDER=opd_data.get("GENDER"),
            HEIGHT=opd_data.get("HEIGHT"),
            WEIGHT=opd_data.get("WEIGHT"),
            PULSE=opd_data.get("PULSE"),
            BP=opd_data.get("BP"),
            ALLERGY=opd_data.get("ALLERGY"),
            IDENTITY=opd_data.get("IDENTITY"),
            NOTE=opd_data.get("NOTE")
        )

    def to_opd_data(self) -> Dict[str, Any]:
        # 轉回 OPD.json 的格式
        return {
            "CHTNO": self.CHTNO,
            "NAME": self.NAME,
            "caseno": self.caseno,
            "SCHDATE": self.SCHDATE,
            "EXEDEPT": self.EXEDEPT,
            "EXEDR": self.EXEDR,
            "Subjective": self.Subjective,
            "Objective": self.Objective,
            "Assessment": [a.dict() for a in self.Assessment],
            # ObjectiveDetails 欄位已移除，所以這裡也不會儲存
            "AGE": self.AGE,
            "GENDER": self.GENDER,
            "HEIGHT": self.HEIGHT,
            "WEIGHT": self.WEIGHT,
            "PULSE": self.PULSE,
            "BP": self.BP,
            "ALLERGY": self.ALLERGY,
            "IDENTITY": self.IDENTITY,
            "NOTE": self.NOTE
        }

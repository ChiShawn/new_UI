// src/services/patientService.ts (最終儲存修正版)

import axios from 'axios';

const API_BASE_URL = '/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use(
  (config) => {
    //const token = localStorage.getItem('token');
    const token = sessionStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// --- 資料介面定義 ---
export interface ChtnoICDXAssessment {
  ICDX: string;
  ICDX_NAME: string;
}

export interface ObjectiveDetail {
  key: string;
  value: string;
  original_line: string;
}

export interface PatientData {
  CHTNO: string; NAME: string; caseno?: string; SCHDATE?: string; EXEDEPT?: string; EXEDR?: string;
  Subjective?: string; Objective?: string; Assessment?: ChtnoICDXAssessment[]; ObjectiveDetails?: ObjectiveDetail[];
  AGE?: number; GENDER?: string; HEIGHT?: number; WEIGHT?: number; BMI?: number;
  PULSE?: number; BP?: string; ALLERGY?: string; IDENTITY?: string; NOTE?: string;
}

export interface HistoricalDataItem {
  RDATE: string;
  TypeDesc: string;
  TEXT: string;
}


// --- API 服務函式 ---

export const getPatientForCurrentUser = async (): Promise<PatientData | null> => {
  try {
    const response = await apiClient.get(`/patients`);
    if (Array.isArray(response.data) && response.data.length > 0) {
      return response.data[0];
    }
    return null;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      throw new Error(error.response.data.detail || `讀取失敗: ${error.response.status}`);
    }
    throw error;
  }
};

// --- savePatientData (已修正) ---
export const savePatientData = async (data: PatientData): Promise<void> => {
  try {
    console.log(`patientService.ts: 準備儲存病患資料，CHTNO: ${data.CHTNO}`);
    
    // 核心修正：從完整的 patientData 物件中，只提取後端更新 API 需要的欄位
    const updatePayload = {
      Subjective: data.Subjective,
      Objective: data.Objective,
      Assessment: data.Assessment,
    };

    console.log("patientService.ts: 將要發送的更新內容:", updatePayload);

    // 只將這個精簡後的物件發送到後端
    await apiClient.put(`/patients/${data.CHTNO}`, updatePayload);
    
    console.log('patientService.ts: 成功發送儲存請求。');
  } catch (error) {
    console.error('patientService.ts: 儲存病患資料失敗:', error);
    if (axios.isAxiosError(error) && error.response) {
      throw new Error(error.response.data.detail || `儲存失敗: ${error.response.status}`);
    }
    throw error;
  }
};

export const getHistoryData = async (): Promise<HistoricalDataItem[]> => {
  try {
    const response = await apiClient.get('/patients/history');
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      throw new Error(error.response.data.detail || `讀取歷史資料失敗: ${error.response.status}`);
    }
    throw new Error('讀取歷史資料時發生未知網路錯誤');
  }
};

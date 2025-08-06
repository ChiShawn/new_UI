// src/services/icdService.ts (最終修正版)

import { apiClient } from './patientService';
import axios from 'axios';

// 定義從後端收到的 ICD 物件格式
export interface ICDAssessment {
  code: string;
  name: string;
}

/**
 * 根據提供的文本內容，向後端請求 ICD-10 診斷碼推論。
 * @param fullText - 包含 Subjective 和/或 Objective 的完整文字。
 * @returns 一個包含 ICDAssessment 物件的陣列。
 */
export const inferIcdCodes = async (fullText: string): Promise<ICDAssessment[]> => {
  try {
    console.log("icdService: 正在發送 ICD 推論請求...");
    
    // 修正：將參數名稱改為更通用的 fullText，並將其包在一個物件中，使用 'text' 作為鍵
    const response = await apiClient.post<ICDAssessment[]>('/icd/infer', {
      text: fullText 
    });

    return response.data;

  } catch (error: unknown) {
    console.error("ICD 推論服務錯誤:", error);

    // 優化錯誤處理，拋出更易讀的錯誤訊息
    if (axios.isAxiosError(error) && error.response) {
      // 嘗試從後端的回應中提取 'detail' 欄位
      const errorDetail = error.response.data?.detail || JSON.stringify(error.response.data);
      throw new Error(`服務錯誤 ${error.response.status}: ${errorDetail}`);
    }
    
    if (error instanceof Error) {
        throw new Error(`請求失敗: ${error.message}`);
    }

    throw new Error('ICD 推論時發生未知的錯誤');
  }
};

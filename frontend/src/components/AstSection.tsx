// frontend/src/components/AstSection.tsx (已新增推論回饋)

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Papa from 'papaparse';
import '../styles/AstSection.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMicrophone, faSpinner, faLightbulb } from '@fortawesome/free-solid-svg-icons';
import { inferIcdCodes, ICDAssessment } from '../services/icdService';
import { useSpeechToText } from '../hooks/useSpeechToText';

// 介面定義
interface DisplayICDItem extends ICDAssessment {
  Icdx: string;
  Ename: string;
  Cname: string;
  color: string;
}

interface AstSectionProps {
  subjectiveText?: string;
  objectiveText?: string;
  assessment?: ICDAssessment[];
  onChange?: (newAssessment: ICDAssessment[]) => void;
}

const icdColorMap: { [key: string]: string } = { N: '#f7c9e6', D: '#c9a4e6', R: '#e6e3a4', Z: '#a4c9e6', O: '#a4e6b3', C: '#e6a4a4', E: '#e6c6a4', T: '#b0b0b0', J: '#a4e6e6', K: '#bfa47a', L: '#c9e6c9', A: '#7a9ae6', B: '#7ae6a4', G: '#a47ae6', H: '#e67a7a', I: '#e6d67a', Q: '#7a8be6', Y: '#ffd600', F: '#888', M: '#8b5c2a', P: '#e6a87a', S: '#7ae6e6', U: '#e67aa4', V: '#7a9be6', W: '#7ae6b3', X: '#a47aa4' };
const normalizeIcdCode = (code: string): string => code.replace('.', '').trim().toUpperCase();

const AstSection: React.FC<AstSectionProps> = ({ subjectiveText = '', objectiveText = '', assessment = [], onChange }) => {
  const [inferState, setInferState] = useState<{ status: 'idle' | 'loading'; error?: string }>({ status: 'idle' });
  const [icdData, setIcdData] = useState<Array<{ Icdx: string; Ename: string; Cname: string; Alias: string }>>([]);
  const [icdMap, setIcdMap] = useState<Map<string, { Ename: string; Cname: string }>>(new Map());
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState<Array<{ Icdx: string; Ename: string; Cname: string; Alias: string }>>([]);
  const [selectedICDs, setSelectedICDs] = useState<ICDAssessment[]>(assessment);
  const activeFieldRef = useRef<'search' | null>(null);
  const [currentSpeechText, setCurrentSpeechText] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const handleSearch = useCallback((query: string) => {
    if (query.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    if (icdData.length === 0) return;
    const lowerQuery = query.toLowerCase();
    const filtered = icdData.filter(item => (item.Icdx && normalizeIcdCode(item.Icdx).includes(normalizeIcdCode(lowerQuery))) || (item.Ename && item.Ename.toLowerCase().includes(lowerQuery)) || (item.Cname && item.Cname.toLowerCase().includes(lowerQuery)) || (item.Alias && item.Alias.toLowerCase().includes(lowerQuery)));
    setSuggestions(filtered);
    setShowSuggestions(true);
  }, [icdData]);

  const handleFinalTranscript = useCallback((transcript: string) => {
    if (activeFieldRef.current === 'search') {
      const finalQuery = searchTerm + (searchTerm ? ' ' : '') + transcript.trim();
      setSearchTerm(finalQuery);
      setCurrentSpeechText('');
      handleSearch(finalQuery);
    }
  }, [searchTerm, handleSearch]);

  const handleInterimTranscript = useCallback((interimTranscript: string) => {
    setCurrentSpeechText(interimTranscript);
    handleSearch(searchTerm + interimTranscript);
  }, [searchTerm, handleSearch]);

  const { isListening, statusMessage, startListening, stopListening, setStatusMessage } = useSpeechToText({ onTranscript: handleFinalTranscript, onInterimTranscript: handleInterimTranscript, lang: 'zh-TW' });

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      activeFieldRef.current = 'search';
      setCurrentSpeechText('');
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  useEffect(() => {
    if (!isListening) {
      activeFieldRef.current = null;
    }
  }, [isListening]);

  useEffect(() => {
    const validAssessment = assessment.filter(item => item && typeof item.code === 'string' && item.code.trim() !== '').map(item => ({ code: normalizeIcdCode(item.code), name: item.name || '' }));
    setSelectedICDs(validAssessment);
  }, [assessment]);

  useEffect(() => {
    fetch('/ICDX.csv')
      .then(res => res.text())
      .then(text => {
        const result = Papa.parse(text, { header: true, skipEmptyLines: true, transformHeader: h => h.trim() });
        setIcdData(result.data as any);
      })
      .catch(err => setStatusMessage("載入 ICDX 資料失敗。"));
  }, [setStatusMessage]);

  useEffect(() => {
    if (icdData.length > 0) {
      const map = new Map<string, { Ename: string; Cname: string }>();
      icdData.forEach(r => {
        if (r.Icdx) map.set(normalizeIcdCode(r.Icdx), { Ename: r.Ename || '', Cname: r.Cname || '' });
      });
      setIcdMap(map);
    }
  }, [icdData]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchTerm(query);
    handleSearch(query);
  };

  const handleSuggestionClick = useCallback((item: { Icdx: string; Ename: string; Cname: string; }) => {
    if (!onChange) return;
    const entryCode = normalizeIcdCode(item.Icdx);
    if (selectedICDs.some(a => normalizeIcdCode(a.code) === entryCode)) {
      setSearchTerm('');
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    const newSelectedICDs = [...selectedICDs, { code: entryCode, name: item.Cname || item.Ename || '' }];
    setSelectedICDs(newSelectedICDs);
    onChange(newSelectedICDs);
    setSearchTerm('');
    setSuggestions([]);
    setShowSuggestions(false);
  }, [onChange, selectedICDs]);

  const handleRemoveIcd = useCallback((index: number) => {
    if (onChange) {
      const newSelectedICDs = selectedICDs.filter((_, i) => i !== index);
      setSelectedICDs(newSelectedICDs);
      onChange(newSelectedICDs);
    }
  }, [onChange, selectedICDs]);

  const handleInferICD = async () => {
    if (!subjectiveText && !objectiveText) {
        setInferState({ status: 'idle', error: "請先完成主訴 (S) 或客觀檢查 (O) 的內容以進行推論。" });
        setTimeout(() => setInferState({ status: 'idle', error: undefined }), 3000);
        return;
    }
    setInferState({ status: 'loading', error: undefined });
    try {
      let combinedText = `Subjective: ${subjectiveText}\n\nObjective: ${objectiveText}`;
      
      const inferredCodes = await inferIcdCodes(combinedText);
      if (onChange) {
        const formattedInferred: ICDAssessment[] = inferredCodes.map(inf => ({ code: inf.code ? normalizeIcdCode(inf.code) : '', name: inf.name || '' })).filter(inf => inf.code !== '');
        const uniqueInferred = formattedInferred.filter(inf => !selectedICDs.some(sel => normalizeIcdCode(sel.code) === normalizeIcdCode(inf.code)));
        const updatedICDs = [...selectedICDs, ...uniqueInferred];
        setSelectedICDs(updatedICDs);
        onChange(updatedICDs);
      }
      setInferState({ status: 'idle' });
    } catch (err: any) {
      setInferState({ status: 'idle', error: `ICD 推論失敗: ${err.message}` });
      setTimeout(() => setInferState({ status: 'idle', error: undefined }), 5000);
    }
  };

  const displayedIcds = useMemo(() => {
    if (icdMap.size === 0) {
      return selectedICDs.map(item => ({ Icdx: item.code, Ename: item.name || '', Cname: '', color: icdColorMap[item.code.charAt(0).toUpperCase()] || '#e0e0e0' } as DisplayICDItem));
    }
    return selectedICDs.map(item => {
      if (!item || typeof item.code !== 'string') return null;
      const code = normalizeIcdCode(item.code);
      const found = icdMap.get(code);
      const color = icdColorMap[code.charAt(0).toUpperCase()] || '#e0e0e0';
      return {
        Icdx: item.code,
        Ename: found?.Ename || item.name || '',
        Cname: found?.Cname || '',
        color
      } as DisplayICDItem;
    }).filter((i): i is DisplayICDItem => i !== null);
  }, [selectedICDs, icdMap]);

  return (
    <div className="ast-card assessment">
      <div className="ast-header"><span className="ast-title">Assessment<span className="ast-section-sub">評估診斷</span></span></div>
      <div className="ast-toolbar-row">
        <button className="ast-btn ast-green-btn" onClick={handleInferICD} disabled={inferState.status === 'loading' || (!subjectiveText && !objectiveText)}>
          {inferState.status === 'loading' ? (
            <><FontAwesomeIcon icon={faSpinner} spin style={{ marginRight: '8px' }} /> 推論中...</>
          ) : (
            <><FontAwesomeIcon icon={faLightbulb} /> 推論</>
          )}
        </button>
        <div style={{ position: 'relative', flex: 1, marginLeft: 8 }} onBlur={() => setTimeout(() => setShowSuggestions(false), 100)}>
          <input
            className="ast-search"
            placeholder="語音或手動輸入 ICD、關鍵字"
            value={isListening && activeFieldRef.current === 'search' ? searchTerm + currentSpeechText : searchTerm}
            onChange={handleSearchChange}
            onFocus={() => handleSearch(searchTerm)}
          />
          {showSuggestions && suggestions.length > 0 && (
            <div className="ast-suggestions">
              {suggestions
                .filter(i => !selectedICDs.some(sel => normalizeIcdCode(sel.code) === normalizeIcdCode(i.Icdx)))
                .slice(0, 10)
                .map((item, idx) => (
                  <div
                    key={`${item.Icdx}-${idx}`}
                    className="ast-suggestion-item"
                    onClick={() => handleSuggestionClick(item)}>
                    {item.Icdx} - {item.Cname} ({item.Ename})
                  </div>
                ))}
            </div>
          )}
        </div>
        <button className="ast-btn ast-red-btn" onClick={() => toggleListening()}>{isListening ? '辨識中...' : <FontAwesomeIcon icon={faMicrophone} />}</button>
      </div>
      {statusMessage && <div style={{ color: 'blue', marginBottom: '10px', marginTop: '5px', textAlign: 'center' }}>{statusMessage}</div>}
      {inferState.error && <div className="ast-error-message">{inferState.error}</div>}
      
      <table className="ast-table">
        <thead>
          <tr>
            <th>項次</th>
            <th>ICD代碼</th>
            <th>英文</th>
            <th>中文</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {inferState.status === 'loading' && (
            <tr>
              <td colSpan={5} className="ast-loading-message-cell">
                <FontAwesomeIcon icon={faSpinner} spin />
                <span style={{ marginLeft: '12px' }}>AI 正在根據病歷進行推論，請稍候...</span>
              </td>
            </tr>
          )}

          {displayedIcds.length === 0 && inferState.status !== 'loading' && (
            <tr><td colSpan={5} className="ast-no-data-message-cell">尚無評估診斷碼</td></tr>
          )}

          {displayedIcds.map((row, idx) => (
            <tr key={`${row.Icdx}-${idx}`}>
              <td>{idx+1}</td>
              <td><span className="ast-icd-tag" style={{background: row.color}}>{row.Icdx}</span></td>
              <td>{row.Ename}</td>
              <td>{row.Cname}</td>
              <td><button className="ast-del" onClick={() => handleRemoveIcd(idx)}>✕</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default AstSection;


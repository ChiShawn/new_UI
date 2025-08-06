// frontend/src/components/SubObSection.tsx (已修正語音開關邏輯)

import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import '../styles/SubObSection.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMicrophone, faFileAudio, faStar, faRobot, faSpinner, faPause, faCircleDot, faListCheck, faSquareCheck, faSquare, faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons';
import { useSpeechToText } from '../hooks/useSpeechToText';
import { getCustomTemplate, saveCustomTemplate } from '../services/templateService';
import { generateText, transcribeAudio } from '../services/chatService';
import { getHistoryData, HistoricalDataItem } from '../services/patientService';

// --- 介面定義 ---
interface SubObSectionProps { subjective?: string; objective?: string; onChange: (fields: { subjective: string; objective: string; }) => void; onGenerateSOAP: (generatedText: string) => void; }
interface CustomTemplateModalProps { isOpen: boolean; type: 'subjective' | 'objective'; onClose: () => void; onSaveSuccess: (type: 'subjective' | 'objective', content: string) => void; }
interface ConfirmationModalProps { isOpen: boolean; message: string; onConfirm: () => void; onCancel: () => void; }
interface HistoricalDataModalProps { isOpen: boolean; onClose: () => void; historicalData: HistoricalDataItem[]; onApply: (selectedItems: HistoricalDataItem[]) => void; }
interface SoapToolbarProps {
    onUploadAudio?: () => void;
    onVoiceInput: () => void;
    onRecord: () => void;
    listening: boolean;
    isRecording: boolean;
    onCustom: () => void;
    uploadStatus: 'idle' | 'uploading';
    stream: MediaStream | null;
    onSelectObjectiveDetailsClick?: () => void;
    isAnyRecording: boolean;
    isAnyListening: boolean;
}


// --- 子元件定義 ---
const CustomTemplateModal: React.FC<CustomTemplateModalProps> = ({ isOpen, type, onClose, onSaveSuccess }) => {
    const [templateContent, setTemplateContent] = useState('');
    const [message, setMessage] = useState('');
    useEffect(() => { if (isOpen) { setMessage(''); setTemplateContent(''); getCustomTemplate(type).then(setTemplateContent).catch(() => setMessage('讀取範本失敗')); } }, [isOpen, type]);
    const handleSave = () => { setMessage('儲存中...'); saveCustomTemplate(type, templateContent).then(() => { setMessage('儲存成功！'); onSaveSuccess(type, templateContent); setTimeout(() => setMessage(''), 2000); }).catch(() => setMessage('儲存失敗')); };
    if (!isOpen) return null;
    return <div className="custom-modal-bg" onClick={onClose}><div className="custom-modal" onClick={(e) => e.stopPropagation()}><div className="modal-title">編輯 {type === 'subjective' ? 'S' : 'O'} 自定義範本</div><p className="modal-desc">您可以在此更新、儲存您的常用病歷範本。</p><textarea className="modal-textarea" value={templateContent} onChange={(e) => setTemplateContent(e.target.value)} rows={15} /><div className="modal-actions"><div className="modal-message">{message}</div><button className="modal-save" onClick={handleSave}>儲存更新</button><button className="modal-cancel" onClick={onClose}>關閉</button></div></div></div>;
};

const ConfirmationModal: React.FC<ConfirmationModalProps> = ({ isOpen, message, onConfirm, onCancel }) => {
    if (!isOpen) return null;
    return <div className="custom-modal-bg" onClick={onCancel}><div className="confirmation-modal" onClick={(e) => e.stopPropagation()}><div className="modal-title">確認</div><p className="modal-desc">{message}</p><div className="modal-actions"><button className="modal-cancel" onClick={onCancel}>取消</button><button className="modal-save" onClick={onConfirm}>確認</button></div></div></div>;
};

const HistoricalDataModal: React.FC<HistoricalDataModalProps> = ({ isOpen, onClose, historicalData, onApply }) => {
    const [localItems, setLocalItems] = useState<HistoricalDataItem[]>([]);
    const [expandedStates, setExpandedStates] = useState<Record<number, boolean>>({});
    useEffect(() => { if (isOpen) { setLocalItems(historicalData.map(item => ({ ...item, selected: false }))); setExpandedStates({}); } }, [isOpen, historicalData]);
    const handleToggleSelect = (index: number) => setLocalItems(p => { const n = [...p]; n[index] = { ...n[index], selected: !n[index].selected }; return n; });
    const handleSelectAll = () => setLocalItems(p => p.map(item => ({ ...item, selected: true })));
    const handleDeselectAll = () => setLocalItems(p => p.map(item => ({ ...item, selected: false })));
    const handleConfirmApply = () => { onApply(localItems.filter(item => item.selected)); onClose(); };
    const handleToggleExpand = (index: number) => setExpandedStates(p => ({ ...p, [index]: !p[index] }));
    const renderTextContent = (text: string) => text.split(/\r?\n/).filter(line => line.trim() !== '').join('\n');
    if (!isOpen) return null;
    return <div className="custom-modal-bg" onClick={onClose}><div className="custom-modal historical-modal" onClick={(e) => e.stopPropagation()}><div className="modal-header"><h2 className="modal-title">選擇歷史紀錄</h2><p className="modal-desc">勾選您希望加入客觀檢查 (Objective) 的歷史報告。</p></div><div className="historical-modal-top-actions"><button className="modal-button" onClick={handleSelectAll}><FontAwesomeIcon icon={faSquareCheck} /> 全選</button><button className="modal-button" onClick={handleDeselectAll}><FontAwesomeIcon icon={faSquare} /> 全不選</button></div><div className="history-list-container">{historicalData.length === 0 ? <div className="no-data-message">無歷史資料可供選擇。</div> : <ul className="history-list">{localItems.map((item, index) => <li key={index} className="history-item"><div className="history-item-header"><label className="history-item-label" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={!!item.selected} onChange={() => handleToggleSelect(index)} /><span><strong>{item.RDATE}</strong> - {item.TypeDesc}</span></label><button onClick={() => handleToggleExpand(index)} className="expand-btn"><FontAwesomeIcon icon={expandedStates[index] ? faChevronUp : faChevronDown} /></button></div>{expandedStates[index] && <div className="history-full-content-display">{renderTextContent(item.TEXT)}</div>}</li>)}</ul>}</div><div className="modal-footer-actions"><button className="modal-save" onClick={handleConfirmApply}>應用選取</button><button className="modal-cancel" onClick={onClose}>關閉</button></div></div></div>;
};

const SoapToolbar: React.FC<SoapToolbarProps> = ({ onUploadAudio, onVoiceInput, onRecord, listening, isRecording, onCustom, onSelectObjectiveDetailsClick, stream, isAnyRecording, isAnyListening }) => {
    const audioVisualizerRef = useRef<HTMLCanvasElement>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const dataArrayRef = useRef<Uint8Array | null>(null);
    const animationFrameIdRef = useRef<number | null>(null);

    const drawAudioVisualizer = useCallback(() => {
        if (!analyserRef.current || !dataArrayRef.current || !audioVisualizerRef.current) return;
        const canvas = audioVisualizerRef.current;
        const canvasCtx = canvas.getContext('2d');
        if (!canvasCtx) return;
        analyserRef.current.getByteFrequencyData(dataArrayRef.current);
        canvasCtx.fillStyle = '#f0f0f0';
        canvasCtx.fillRect(0, 0, canvas.width, canvas.height);
        const barWidth = (canvas.width / dataArrayRef.current.length) * 2.5;
        let x = 0;
        for (let i = 0; i < dataArrayRef.current.length; i++) {
            const barHeight = dataArrayRef.current[i] / 2.5;
            canvasCtx.fillStyle = 'rgb(0, 150, 255)';
            canvasCtx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
            x += barWidth + 1;
        }
    }, []);
    
    useEffect(() => {
        const animate = () => {
          drawAudioVisualizer();
          animationFrameIdRef.current = requestAnimationFrame(animate);
        };
        if (isRecording && stream) {
          if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
          }
          if (audioContextRef.current.state === 'suspended') {
            audioContextRef.current.resume();
          }
          if (!analyserRef.current) {
            const source = audioContextRef.current.createMediaStreamSource(stream);
            const analyser = audioContextRef.current.createAnalyser();
            analyser.fftSize = 128;
            source.connect(analyser);
            analyserRef.current = analyser;
            dataArrayRef.current = new Uint8Array(analyser.frequencyBinCount);
          }
          animate();
        }
        return () => {
          if (animationFrameIdRef.current) cancelAnimationFrame(animationFrameIdRef.current);
          if (stream === null && audioContextRef.current && audioContextRef.current.state !== 'closed') {
            audioContextRef.current.close().then(() => { audioContextRef.current = null; analyserRef.current = null; });
          }
        };
    }, [isRecording, stream, drawAudioVisualizer]);

    const speechButtonDisabled = isAnyRecording || (isAnyListening && !listening);
    const recordButtonDisabled = isAnyListening || (isAnyRecording && !isRecording);

    return (
        <div className="subob-toolbar-text">
            <button type="button" className="custom-btn" onClick={onCustom}><FontAwesomeIcon icon={faStar} />自定義</button>
            <div className="subob-toolbar-right">
                {onSelectObjectiveDetailsClick && <button type="button" className="audio-btn" onClick={onSelectObjectiveDetailsClick}><FontAwesomeIcon icon={faListCheck} /> 檢查數據</button>}
                {onUploadAudio && <button type="button" className="audio-btn" onClick={onUploadAudio}><FontAwesomeIcon icon={faFileAudio} /> 上傳</button>}
                <button type="button" className={`speech-btn ${listening ? 'listening' : ''}`} onClick={onVoiceInput} disabled={speechButtonDisabled}>{listening ? <FontAwesomeIcon icon={faPause} /> : <FontAwesomeIcon icon={faMicrophone} />} 語音</button>
                <button type="button" className={`record-btn ${isRecording ? 'recording' : ''}`} onClick={onRecord} disabled={recordButtonDisabled}>{isRecording ? <FontAwesomeIcon icon={faPause} /> : <FontAwesomeIcon icon={faCircleDot} />} 錄音</button>
                <canvas ref={audioVisualizerRef} width="80" height="30" style={{ display: isRecording ? 'block' : 'none', backgroundColor: '#f0f0f0', borderRadius: '4px' }} />
            </div>
        </div>
    );
};

const SpeechStatusNotification: React.FC<{ message: string }> = ({ message }) => { if (!message) return null; return <div className="speech-notification">{message}</div>; };

// ===========================================
// 主元件 (SubObSection)
// ===========================================
const SubObSection: React.FC<SubObSectionProps> = ({ subjective = '', objective = '', onChange, onGenerateSOAP }) => {
    const [generateState, setGenerateState] = useState<{ type: 'FillTemplate' | 'SOAP'; status: 'idle' | 'loading' | 'error'; error?: string }>({ type: 'SOAP', status: 'idle' });
    const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
    const [editingTemplateType, setEditingTemplateType] = useState<'subjective' | 'objective'>('subjective');
    const [uploadState, setUploadState] = useState<{ status: 'idle' | 'uploading'; field: 'subjective' | 'objective' | null, error?: string }>({ status: 'idle', field: null });
    const activeFieldRef = useRef<'subjective' | 'objective' | null>(null);
    const audioInputRef = useRef<HTMLInputElement>(null);
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [confirmModalMessage, setConfirmModalMessage] = useState('');
    const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);
    const [currentSpeechText, setCurrentSpeechText] = useState('');
    const currentBaseTextRef = useRef<string>('');
    const textareaRefS = useRef<HTMLTextAreaElement>(null);
    const textareaRefO = useRef<HTMLTextAreaElement>(null);
    const cursorPositionRef = useRef<{ start: number, end: number } | null>(null);
    const [isRecording, setIsRecording] = useState(false);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const currentStreamRef = useRef<MediaStream | null>(null);
    const [localSubjective, setLocalSubjective] = useState(subjective);
    const [localObjective, setLocalObjective] = useState(objective);
    const [isHistoricalModalOpen, setIsHistoricalModalOpen] = useState(false);
    const [historicalData, setHistoricalData] = useState<HistoricalDataItem[]>([]);

    const handleInputChange = useCallback((key: 'subjective' | 'objective', value: string) => { if (key === 'subjective') { setLocalSubjective(value); onChange({ subjective: value, objective: localObjective }); } else { setLocalObjective(value); onChange({ subjective: localSubjective, objective: value }); } }, [localSubjective, localObjective, onChange]);
    const handleFinalTranscript = useCallback((transcript: string) => { if (activeFieldRef.current) { const key = activeFieldRef.current; let finalContent = currentBaseTextRef.current; const trimmedTranscript = (transcript || '').trim(); const cursor = cursorPositionRef.current; if (cursor) { finalContent = finalContent.substring(0, cursor.start) + trimmedTranscript + finalContent.substring(cursor.end); setTimeout(() => { const target = key === 'subjective' ? textareaRefS.current : textareaRefO.current; if (target) target.setSelectionRange(cursor.start + trimmedTranscript.length, cursor.start + trimmedTranscript.length); }, 0); } else { finalContent += (finalContent && trimmedTranscript ? '\n' : '') + trimmedTranscript; } handleInputChange(key, finalContent); setCurrentSpeechText(''); cursorPositionRef.current = null; } }, [handleInputChange]);
    const handleInterimTranscript = useCallback((interimTranscript: string) => { setCurrentSpeechText(interimTranscript); }, []);
    const { isListening, statusMessage, startListening, stopListening, setStatusMessage } = useSpeechToText({ onTranscript: handleFinalTranscript, onInterimTranscript: handleInterimTranscript, lang: 'zh-TW' });
    
    const openTemplateModal = useCallback((type: 'subjective' | 'objective') => { setIsTemplateModalOpen(true); setEditingTemplateType(type); }, []);
    const handleTemplateSaveSuccess = useCallback((type: 'subjective' | 'objective', content: string) => { setIsTemplateModalOpen(false); setStatusMessage(`${type === 'subjective' ? 'S' : 'O'} 自定義範本更新成功！`); setTimeout(() => setStatusMessage(''), 3000); }, [setStatusMessage]);
    const cleanupAudioResources = useCallback(() => { if (currentStreamRef.current) { currentStreamRef.current.getTracks().forEach(track => track.stop()); currentStreamRef.current = null; } }, []);
    const stopRecordingHandler = useCallback(() => { if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') { mediaRecorderRef.current.stop(); } cleanupAudioResources(); setIsRecording(false); }, [cleanupAudioResources]);
    const startRecordingHandler = useCallback(async (field: 'subjective' | 'objective') => { if (isListening) { stopListening(); } activeFieldRef.current = field; try { const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); currentStreamRef.current = stream; let mimeType = 'audio/webm'; if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) { mimeType = 'audio/webm;codecs=opus'; } mediaRecorderRef.current = new MediaRecorder(stream, { mimeType }); audioChunksRef.current = []; mediaRecorderRef.current.ondataavailable = (event) => { if (event.data.size > 0) audioChunksRef.current.push(event.data); }; mediaRecorderRef.current.onstop = async () => { setIsRecording(false); cleanupAudioResources(); const audioBlob = new Blob(audioChunksRef.current, { type: mimeType }); if (audioBlob.size === 0) { setStatusMessage('錄音完成，但未捕獲到音訊。'); setTimeout(() => setStatusMessage(''), 3000); return; } const audioFile = new File([audioBlob], `recorded_audio.webm`, { type: mimeType }); setStatusMessage('辨識中...'); try { const transcribedText = await transcribeAudio(audioFile); const currentText = field === 'subjective' ? localSubjective : localObjective; handleInputChange(field, (currentText ? currentText + '\n' : '') + transcribedText.trim()); setStatusMessage('辨識完成！'); } catch (e: any) { setStatusMessage(`辨識失敗: ${e.message}`); } finally { setTimeout(() => setStatusMessage(''), 3000); } }; mediaRecorderRef.current.start(); setIsRecording(true); setStatusMessage('錄音中...'); } catch (err: any) { setStatusMessage(`無法啟動錄音: ${err.message}`); setIsRecording(false); } }, [isListening, stopListening, handleInputChange, setStatusMessage, cleanupAudioResources, localSubjective, localObjective]);
    const handleRecordButtonClick = useCallback((field: 'subjective' | 'objective') => {
        if (isRecording && activeFieldRef.current === field) {
            stopRecordingHandler();
        } else if (!isRecording && !isListening) {
            startRecordingHandler(field);
        }
    }, [isRecording, isListening, activeFieldRef, startRecordingHandler, stopRecordingHandler]);
    
    /**
     * 【已修改】
     * 強化了 toggleListening 的邏輯，確保狀態切換的唯一性。
     */
    const toggleListening = useCallback((key: 'subjective' | 'objective') => {
        if (isRecording) return; // 錄音中，不執行任何語音操作

        const isCurrentlyListeningForThisField = isListening && activeFieldRef.current === key;

        if (isCurrentlyListeningForThisField) {
            // 如果當前欄位正在監聽，則明確停止
            stopListening();
        } else {
            // 如果有任何其他欄位正在監聽，先停止它
            if (isListening) {
                stopListening();
            }
            // 設定當前要操作的欄位
            activeFieldRef.current = key;
            const textarea = key === 'subjective' ? textareaRefS.current : textareaRefO.current;
            if (textarea) {
                cursorPositionRef.current = { start: textarea.selectionStart, end: textarea.selectionEnd };
                currentBaseTextRef.current = textarea.value;
            } else {
                currentBaseTextRef.current = key === 'subjective' ? localSubjective : localObjective;
            }
            // 開始監聽
            startListening();
        }
    }, [isRecording, isListening, stopListening, startListening, localSubjective, localObjective]);

    /**
     * 【新增】
     * 使用 useEffect 來監聽 isListening 狀態。
     * 只有當語音辨識完全結束後 (isListening 變為 false)，才清理 activeFieldRef。
     */
    useEffect(() => {
        if (!isListening) {
            activeFieldRef.current = null;
        }
    }, [isListening]);

    const handleAudioUpload = async (file: File, key: 'subjective' | 'objective') => { setUploadState({ status: 'uploading', field: key }); setStatusMessage('辨識中...'); try { const transcribedText = await transcribeAudio(file); const currentText = key === 'subjective' ? localSubjective : localObjective; handleInputChange(key, (currentText ? currentText + '\n' : '') + transcribedText.trim()); setStatusMessage('辨識完成！'); } catch (error: any) { setStatusMessage(`辨識失敗: ${error.message}`); } finally { setUploadState({ status: 'idle', field: null }); setTimeout(() => setStatusMessage(''), 3000); } };
    const handleGenerate = useCallback(async (type: 'FillTemplate' | 'SOAP') => { setGenerateState({ type, status: 'loading' }); try { const generatedContent = await generateText(type, localSubjective || '', localObjective || ''); if (type === 'FillTemplate') { handleInputChange('subjective', generatedContent.trim()); } else { handleInputChange('objective', generatedContent.trim()); onGenerateSOAP(generatedContent.trim()); } setGenerateState({ type, status: 'idle' }); } catch (e: any) { setGenerateState({ type, status: 'error', error: `生成失敗: ${e.message}` }); } }, [localSubjective, localObjective, onGenerateSOAP, handleInputChange]);
    const handleClearButtonClick = useCallback((field: 'subjective' | 'objective') => { setConfirmModalMessage(`確定要清空 ${field} 內容嗎？`); setConfirmAction(() => () => handleInputChange(field, '')); setIsConfirmModalOpen(true); }, [handleInputChange]);
    const handleOpenHistoricalModal = useCallback(() => { setIsHistoricalModalOpen(true); }, []);
    const handleApplyHistoricalData = useCallback((selectedItems: HistoricalDataItem[]) => { const selectedTexts = selectedItems.map(item => `[${item.RDATE} ${item.TypeDesc}]\n${item.TEXT.trim()}`); const newContent = selectedTexts.join('\n\n'); handleInputChange('objective', (localObjective ? localObjective + '\n\n' : '') + newContent); setStatusMessage('已將歷史資料加入客觀檢查。'); setTimeout(() => setStatusMessage(''), 3000); }, [localObjective, handleInputChange, setStatusMessage]);
    
    useEffect(() => { setLocalSubjective(subjective); }, [subjective]);
    useEffect(() => { setLocalObjective(objective); }, [objective]);
    
    useEffect(() => {
        if (isHistoricalModalOpen) {
            const loadHistory = async () => {
                setStatusMessage('正在載入歷史資料...');
                try {
                    const data = await getHistoryData();
                    setHistoricalData(data);
                    setStatusMessage('');
                } catch (error: any) {
                    setStatusMessage(`載入歷史資料失敗: ${error.message}`);
                    setTimeout(() => setStatusMessage(''), 5000);
                }
            };
            loadHistory();
        }
    }, [isHistoricalModalOpen, setStatusMessage]);

    useEffect(() => { return () => cleanupAudioResources(); }, [cleanupAudioResources]);
    const getSubjectiveValue = useMemo(() => { if (isListening && activeFieldRef.current === 'subjective') { const base = currentBaseTextRef.current || ''; const cursor = cursorPositionRef.current; const speech = currentSpeechText || ''; if (cursor) return base.substring(0, cursor.start) + speech + base.substring(cursor.end); return base + (base && speech ? '\n' : '') + speech; } return localSubjective; }, [isListening, currentSpeechText, localSubjective]);
    const getObjectiveValue = useMemo(() => { if (isListening && activeFieldRef.current === 'objective') { const base = currentBaseTextRef.current || ''; const cursor = cursorPositionRef.current; const speech = currentSpeechText || ''; if (cursor) return base.substring(0, cursor.start) + speech + base.substring(cursor.end); return base + (base && speech ? '\n' : '') + speech; } return localObjective; }, [isListening, currentSpeechText, localObjective]);
    
    return (
        <div className="subob-section">
            <SpeechStatusNotification message={statusMessage} />
            <CustomTemplateModal isOpen={isTemplateModalOpen} type={editingTemplateType} onClose={() => setIsTemplateModalOpen(false)} onSaveSuccess={handleTemplateSaveSuccess} />
            <ConfirmationModal isOpen={isConfirmModalOpen} message={confirmModalMessage} onConfirm={() => { if (confirmAction) confirmAction(); setIsConfirmModalOpen(false); }} onCancel={() => setIsConfirmModalOpen(false)} />
            <HistoricalDataModal isOpen={isHistoricalModalOpen} onClose={() => setIsHistoricalModalOpen(false)} historicalData={historicalData} onApply={handleApplyHistoricalData} />
            <input type="file" accept="audio/*" ref={audioInputRef} style={{ display: 'none' }} onChange={(e) => { if (e.target.files?.[0] && activeFieldRef.current) handleAudioUpload(e.target.files[0], activeFieldRef.current); e.target.value = ''; }} />
            
            <div className="subob-card subjective">
                <div className="subob-header"><span className="subob-title">Subjective</span><span className="subob-section-sub">主觀敘述</span></div>
                <div className="subob-toolbar-row">
                    <SoapToolbar 
                        onUploadAudio={() => { activeFieldRef.current = 'subjective'; audioInputRef.current?.click(); }} 
                        onVoiceInput={() => toggleListening('subjective')} 
                        onRecord={() => handleRecordButtonClick('subjective')} 
                        onCustom={() => openTemplateModal('subjective')} 
                        listening={isListening && activeFieldRef.current === 'subjective'} 
                        isRecording={isRecording && activeFieldRef.current === 'subjective'} 
                        isAnyRecording={isRecording}
                        isAnyListening={isListening}
                        uploadStatus={uploadState.field === 'subjective' ? uploadState.status : 'idle'} 
                        stream={isRecording && activeFieldRef.current === 'subjective' ? currentStreamRef.current : null} 
                    />
                </div>
                <textarea className="subob-textarea" value={getSubjectiveValue} onChange={e => handleInputChange('subjective', e.target.value)} rows={10} placeholder="點擊「語音」按鈕開始即時辨識..." ref={textareaRefS}/>
                <div className="infer-btn-row"><button type="button" className="clear-btn" onClick={() => handleClearButtonClick('subjective')}>清空</button><button type="button" className="infer-btn-s" onClick={() => handleGenerate('FillTemplate')} disabled={generateState.status === 'loading'}>{generateState.status === 'loading' && generateState.type === 'FillTemplate' ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faRobot} />} 生成</button></div>
            </div>

            <div className="subob-card objective">
                <div className="subob-header"><span className="subob-title">Objective</span><span className="subob-section-sub">客觀檢查</span></div>
                <div className="subob-toolbar-row">
                    <SoapToolbar 
                        onSelectObjectiveDetailsClick={handleOpenHistoricalModal} 
                        onCustom={() => openTemplateModal('objective')} 
                        onVoiceInput={() => toggleListening('objective')} 
                        onRecord={() => handleRecordButtonClick('objective')} 
                        listening={isListening && activeFieldRef.current === 'objective'} 
                        isRecording={isRecording && activeFieldRef.current === 'objective'} 
                        isAnyRecording={isRecording}
                        isAnyListening={isListening}
                        uploadStatus={uploadState.field === 'objective' ? uploadState.status : 'idle'} 
                        stream={isRecording && activeFieldRef.current === 'objective' ? currentStreamRef.current : null} 
                    />
                </div>
                <textarea className="subob-textarea" value={getObjectiveValue} onChange={e => handleInputChange('objective', e.target.value)} rows={10} placeholder="可由此處手動修正、輸入內容，或點擊「檢查數據」載入歷史資料..." ref={textareaRefO}/>
                <div className="infer-btn-row"><button type="button" className="clear-btn" onClick={() => handleClearButtonClick('objective')}>清空</button><button type="button" className="infer-btn" onClick={() => handleGenerate('SOAP')} disabled={generateState.status === 'loading'}>{generateState.status === 'loading' && generateState.type === 'SOAP' ? <FontAwesomeIcon icon={faSpinner} spin /> : <><FontAwesomeIcon icon={faRobot} /> 生成</>}</button></div>
            </div>
        </div>
    );
};

export default SubObSection;

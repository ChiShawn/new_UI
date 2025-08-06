// HistorySelectorModal.tsx
import React, { useEffect, useState } from 'react';
import '../styles/SubObSection.css';

interface HistoryItem {
  RDATE: string;
  TypeDesc: string;
  TEXT: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (selected: string[]) => void;
  chtno: string;
}

const HistorySelectorModal: React.FC<Props> = ({ isOpen, onClose, onInsert, chtno }) => {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [selectedItems, setSelectedItems] = useState<Set<number>>(new Set());
  const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!isOpen) return;
    const loadHistory = async () => {
      try {
        const response = await fetch(`/data/${chtno}/history.json`);
        const data = await response.json();
        setHistory(data);
      } catch (err) {
        console.error("載入歷史資料錯誤:", err);
      }
    };
    loadHistory();
  }, [isOpen, chtno]);

  const toggleItem = (index: number) => {
    const newSet = new Set(selectedItems);
    newSet.has(index) ? newSet.delete(index) : newSet.add(index);
    setSelectedItems(newSet);
  };

  const toggleExpand = (index: number) => {
    const newSet = new Set(expandedItems);
    newSet.has(index) ? newSet.delete(index) : newSet.add(index);
    setExpandedItems(newSet);
  };

  const handleSelectAll = () => {
    const all = new Set<number>();
    history.forEach((_, i) => all.add(i));
    setSelectedItems(all);
  };

  const handleDeselectAll = () => {
    setSelectedItems(new Set());
  };

  const handleInsert = () => {
    const selected = Array.from(selectedItems).map(i => getDisplayContent(history[i]));
    onInsert(selected);
    onClose();
  };

  const getDisplayContent = (item: HistoryItem): string => {
    const raw = item.TEXT || "";
    const lines = raw.split(/\r?\n/).map(line => line.trim());

    // 針對 'LAB-檢驗類' 報告，過濾掉表頭資訊
    if (item.TypeDesc.includes('LAB')) {
      const headerEndIndex = lines.findIndex(line => line.includes("報告時間"));
      if (headerEndIndex !== -1) {
        // 回傳 "報告時間" 那一行之後的所有非空行
        return lines.slice(headerEndIndex + 1).filter(line => line.length > 0).join("\n");
      }
    }
    
    // 通用規則：過濾掉所有空行
    const meaningfulLines = lines.filter(line => line.length > 0);

    // 若第一行只是重複報告類型，則移除它
    if (meaningfulLines.length > 0 && item.TypeDesc && meaningfulLines[0].includes(item.TypeDesc)) {
      meaningfulLines.shift();
    }
    
    return meaningfulLines.join("\n");
  };
  
  const renderItem = (item: HistoryItem, index: number) => {
      const fullContent = getDisplayContent(item);
      // 如果沒有內容，則不顯示此項目
      if (!fullContent) return null;

      const firstLine = fullContent.split('\n')[0] || '';
      const summary = firstLine.slice(0, 50) + (firstLine.length > 50 ? '...' : '');

      return (
        <li key={index} className="history-item">
          <div className="history-item-main-row">
            <label className="history-item-label">
              <input
                type="checkbox"
                checked={selectedItems.has(index)}
                onChange={() => toggleItem(index)}
              />
              <span className="history-item-summary">{summary}</span>
            </label>
            <button className="expand-btn" onClick={() => toggleExpand(index)}>
              {expandedItems.has(index) ? '收合' : '展開'}
            </button>
          </div>
          {expandedItems.has(index) && (
            <div className="history-full-content-display">
              {fullContent}
            </div>
          )}
        </li>
      );
  };


  return isOpen ? (
    <div className="custom-modal-bg">
      <div className="custom-modal historical-modal">
        <div className="modal-title">選擇歷史紀錄</div>
        <div className="modal-desc">請選擇要插入的客觀檢查 (Objective) 的歷史報告。</div>
        <div className="modal-actions historical-modal-top-actions">
          <button className="modal-button" onClick={handleSelectAll}>全選</button>
          <button className="modal-button" onClick={handleDeselectAll}>全不選</button>
        </div>
        <div className="history-list-container">
          {history.length === 0 ? (
             <div className="no-data-message">尚無歷史紀錄</div>
          ) : (
            <ul className="history-list">
              {history.map((item, index) => renderItem(item, index))}
            </ul>
          )}
        </div>
        <div className="modal-actions">
          <button className="modal-save" onClick={handleInsert}>插入選擇</button>
          <button className="modal-cancel" onClick={onClose}>取消</button>
        </div>
      </div>
    </div>
  ) : null;
};

export default HistorySelectorModal;

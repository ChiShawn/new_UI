// frontend/src/App.tsx

import React, { useState, useRef, useEffect } from 'react';
import './App.css';
import HospitalLogo from './assets/logo.png';
import InfoSection from './components/InfoSection';
import SubObSection from './components/SubObSection';
import AstSection from './components/AstSection';
import PlanSection from './components/PlanSection';
import UserManagement from './components/UserManagement';
import TopBar from './components/TopBar';
import { PatientData, getPatientForCurrentUser, savePatientData } from './services/patientService';

function App() {
  const [loggedIn, setLoggedIn] = useState(() => !!sessionStorage.getItem('token'));
  const [currentUser, setCurrentUser] = useState<string | null>(() => sessionStorage.getItem('currentUser'));
  const [currentRole, setCurrentRole] = useState<string | null>(() => sessionStorage.getItem('currentRole'));
  const [currentName, setCurrentName] = useState<string | null>(() => sessionStorage.getItem('currentName'));
  const [currentTitle, setCurrentTitle] = useState<string | null>(() => sessionStorage.getItem('currentTitle'));
  const [currentDept, setCurrentDept] = useState<string | null>(() => sessionStorage.getItem('currentDept'));
  
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showUserMgmt, setShowUserMgmt] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [pwd1, setPwd1] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [pwdMsg, setPwdMsg] = useState('');
  const [patientData, setPatientData] = useState<PatientData | null>(null);
  const [loading, setLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [aiPlanText, setAiPlanText] = useState('');
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [agreeChecked, setAgreeChecked] = useState(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false); };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ====================================================================
  // 【新增】防止意外關閉或重新整理頁面的 useEffect
  // ====================================================================
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      // 只有在有病患資料（代表正在編輯中）時才觸發提示
      if (patientData) {
        event.preventDefault();
        // 這是觸發瀏覽器原生提示的標準做法
        event.returnValue = ''; 
      }
    };

    // 在 window 上新增事件監聽
    window.addEventListener('beforeunload', handleBeforeUnload);

    // 在元件卸載時清除事件監聽，避免記憶體洩漏
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [patientData]); // 依賴 patientData，確保監聽器能取到最新的狀態
  // ====================================================================
  // 【新增結束】
  // ====================================================================


  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) { setError('帳號和密碼不得為空'); return; }
    setError('');
    try {
      const res = await fetch('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowDisclaimer(true);
        sessionStorage.setItem('tempToken', data.access_token);
        sessionStorage.setItem('tempCurrentUser', data.username);
        sessionStorage.setItem('tempCurrentRole', data.role);
        sessionStorage.setItem('tempCurrentName', data.name);
        sessionStorage.setItem('tempCurrentTitle', data.title);
        sessionStorage.setItem('tempCurrentDept', data.department);
      } else {
        setError(data.detail || '登入失敗');
      }
    } catch (err) { setError('伺服器連線失敗'); }
  };

  const handleDisclaimerAgree = () => {
    if (!agreeChecked) {
      alert('您必須勾選同意免責聲明才能繼續！');
      return;
    }
    
    const token = sessionStorage.getItem('tempToken');
    const user = sessionStorage.getItem('tempCurrentUser');
    const role = sessionStorage.getItem('tempCurrentRole');
    const name = sessionStorage.getItem('tempCurrentName');
    const title = sessionStorage.getItem('tempCurrentTitle');
    const dept = sessionStorage.getItem('tempCurrentDept');

    setLoggedIn(true);
    setCurrentUser(user);
    setCurrentRole(role);
    setCurrentName(name);
    setCurrentTitle(title);
    setCurrentDept(dept);

    if (token) sessionStorage.setItem('token', token);
    if (user) sessionStorage.setItem('currentUser', user);
    if (role) sessionStorage.setItem('currentRole', role);
    if (name) sessionStorage.setItem('currentName', name);
    if (title) sessionStorage.setItem('currentTitle', title);
    if (dept) sessionStorage.setItem('currentDept', dept);
    
    ['tempToken', 'tempCurrentUser', 'tempCurrentRole', 'tempCurrentName', 'tempCurrentTitle', 'tempCurrentDept'].forEach(item => sessionStorage.removeItem(item));
    
    setShowDisclaimer(false);
    setAgreeChecked(false);
  };

  const handleDisclaimerCancel = () => {
    ['tempToken', 'tempCurrentUser', 'tempCurrentRole', 'tempCurrentName', 'tempCurrentTitle', 'tempCurrentDept'].forEach(item => sessionStorage.removeItem(item));
    setShowDisclaimer(false);
    setLoggedIn(false);
    setAgreeChecked(false);
  };

  const handleLogout = () => {
    setLoggedIn(false);
    sessionStorage.clear();
    setPatientData(null);
    setAiPlanText('');
    setShowUserMgmt(false);
  };

  const handleChangePassword = async () => {
    setPwdMsg('');
    if (pwd1 === '' || pwd2 === '') { setPwdMsg('密碼不能為空'); return; }
    if (pwd1 !== pwd2) { setPwdMsg('兩次輸入的密碼不一致'); return; }
    if (!currentUser) { setPwdMsg('無法獲取使用者資訊，請重新登入'); return; }
    try {
      const token = sessionStorage.getItem('token');
      const response = await fetch(`/auth/users/${currentUser}/password`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ password: pwd1 }) });
      const data = await response.json();
      if (response.ok) {
        setPwdMsg('密碼修改成功！');
        setPwd1('');
        setPwd2('');
        setTimeout(() => { setShowPwdModal(false); setPwdMsg(''); }, 1500);
      } else {
        setPwdMsg(`修改失敗: ${data.detail || '未知錯誤'}`);
      }
    } catch (error) {
      setPwdMsg('修改密碼時發生錯誤');
    }
  };

  const handleResetPatientData = () => {
    if (window.confirm('確定要清除目前的病患資料並重置頁面嗎？')) {
      setPatientData(null);
      setAiPlanText('');
      setError('');
      setSaveMessage('');
    }
  };

  const handleLoadPatientData = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getPatientForCurrentUser();
      if (data) {
        setPatientData(data);
        alert('病人資料已成功載入！');
      } else {
        setPatientData(null);
        alert('找不到當前使用者的病人資料。');
      }
    } catch (err) {
      setError(`讀取當前病患資料失敗: ${err instanceof Error ? err.message : '未知錯誤'}`);
      setPatientData(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSavePatientData = async () => {
    if (!patientData) { setSaveMessage("沒有可儲存的病患資料。"); setTimeout(() => setSaveMessage(''), 3000); return; }
    setIsSaving(true);
    setSaveMessage("儲存中...");
    try {
      await savePatientData(patientData);
      setSaveMessage("儲存成功！");
    } catch (err: any) {
      setSaveMessage(`儲存失敗: ${err.message}`);
    } finally {
      setIsSaving(false);
      setTimeout(() => setSaveMessage(''), 3000);
    }
  };

  const handleGeneratedSOAP = (generatedText: string) => {
    const planMatch = generatedText.match(/### Plan\s*([\s\S]*)/i);
    setAiPlanText(planMatch ? planMatch[1].trim() : "AI did not provide a plan.");
  };

  if (!loggedIn && !showDisclaimer) {
    return (
      <div className="login-container">
        <div className="login-card">
          <img src={HospitalLogo} alt="醫院 Logo" className="hospital-logo" />
          <h1 className="login-title">AiCare 智慧門診輔助模組</h1>
          <form onSubmit={handleLogin}><div className="input-group"><label htmlFor="username">帳號</label><input type="text" id="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="請輸入帳號" required className="login-input" /></div><div className="input-group"><label htmlFor="password">密碼</label><input type="password" id="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="請輸入密碼" required className="login-input" /></div>{error && <p className="error-message">{error}</p>}<button type="submit" className="login-button">登入</button></form>
        </div>
      </div>
    );
  }

  if (showDisclaimer) {
    return (
      <div className="custom-modal-bg">
        <div className="confirmation-modal" style={{ maxWidth: '600px' }}>
          <div className="modal-title">免責聲明</div>
          <div className="disclaimer-content">
            <p>本系統所顯示之醫療資訊僅供參考，不應取代專業醫療建議、診斷或治療。</p>
            <p>使用者應自行對其使用本系統所獲得之資訊負責，並在任何醫療決策前諮詢合格的醫療專業人員。</p>
            <p>本系統不保證資訊的完整性、準確性、時效性或適用性，亦不對因使用或無法使用本系統所導致的任何損害承擔責任。</p>
            <p>您同意所有輸入或產生的資料將依照本院隱私政策和資料使用條款進行處理。</p>
            <p>請仔細閱讀並理解以上條款。點擊「我同意並登入」即表示您已閱讀、理解並同意本免責聲明全部內容。</p>
          </div>
          <div className="disclaimer-checkbox-row">
            <input type="checkbox" id="agreeToDisclaimer" checked={agreeChecked} onChange={(e) => setAgreeChecked(e.target.checked)} />
            <label htmlFor="agreeToDisclaimer">我已閱讀並同意以上免責聲明</label>
          </div>
          <div className="modal-actions">
            <button className="modal-cancel" onClick={handleDisclaimerCancel}>取消</button>
            <button className="modal-save" onClick={handleDisclaimerAgree}>我同意並登入</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="main-container">
      <TopBar 
        onReset={handleResetPatientData}
        onLogoClick={() => setShowUserMgmt(false)} 
        onSavePatient={handleSavePatientData} 
        isSaving={isSaving} 
        canSave={!!patientData} 
        saveMessage={saveMessage} 
        onLoadPatient={handleLoadPatientData} 
        loading={loading} 
        error={error} 
        currentDept={currentDept} 
        currentName={currentName} 
        currentTitle={currentTitle}
      >
        <div className="topbar-menu-wrapper" ref={menuRef}><button className="topbar-menu-btn" onClick={() => setMenuOpen(v => !v)}>☰</button>{menuOpen && (<div className="topbar-menu-dropdown"><button onClick={() => { setShowPwdModal(true); setMenuOpen(false); }}>修改密碼</button>{(currentRole === 'admin' || currentRole === 'manager') && (<button onClick={() => { setShowUserMgmt(v => !v); setMenuOpen(false); }}>{showUserMgmt ? '返回主頁' : '用戶管理'}</button>)}<button onClick={handleLogout}>登出</button></div>)}</div>
      </TopBar>
      {showPwdModal && (<div className="modal-bg"><div className="confirmation-modal"><h3>修改密碼</h3><input type="password" placeholder="新密碼" value={pwd1} onChange={e => setPwd1(e.target.value)} /><input type="password" placeholder="確認新密碼" value={pwd2} onChange={e => setPwd2(e.target.value)} /><div style={{ color: pwdMsg.includes('成功') ? 'green' : 'red', minHeight: '20px' }}>{pwdMsg}</div><div className="modal-actions"><button className="modal-cancel" onClick={() => { setShowPwdModal(false); setPwd1(''); setPwd2(''); setPwdMsg(''); }}>取消</button><button className="modal-save" onClick={handleChangePassword}>儲存</button></div></div></div>)}
      
      <div className="main-content">
        {showUserMgmt ? (<UserManagement currentRole={currentRole || ''} currentUser={currentUser || ''} />) : (
          <>
            <InfoSection patientData={patientData} />
            <SubObSection
              subjective={patientData?.Subjective ?? ''}
              objective={patientData?.Objective ?? ''}
              onChange={({ subjective, objective }) => {
                if (patientData) {
                  setPatientData({ ...patientData, Subjective: subjective, Objective: objective });
                }
              }}
              onGenerateSOAP={handleGeneratedSOAP}
            />
            <AstSection
              subjectiveText={patientData?.Subjective}
              objectiveText={patientData?.Objective}
              assessment={patientData?.Assessment}
              onChange={newAssessment => {
                if (patientData) {
                  setPatientData({ ...patientData, Assessment: newAssessment });
                }
              }}
            />
            <PlanSection planText={aiPlanText} />
          </>
        )}
      </div>
    </div>
  );
}

export default App;


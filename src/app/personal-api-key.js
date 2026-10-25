import { getPersonalApiKeySettings, savePersonalApiKeySettings } from '../config.js';
import { visibilityIcon } from '../ui-icons.js';

function init() {
    const row = document.getElementById('personal-api-key-row');
    if (!row) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'personal-api-dialog';
    dialog.setAttribute('aria-labelledby', 'personal-api-title');
    dialog.innerHTML = `
        <form method="dialog">
            <h2 id="personal-api-title">API 인증키 설정</h2>
            <label class="personal-api-option"><input type="radio" name="api-mode" value="developer"> 개발자 인증키 <small>앱에서 제공하는 공용 인증키를 사용합니다.</small></label>
            <label class="personal-api-option"><input type="radio" name="api-mode" value="personal"> 나의 인증키 <small>직접 발급받은 브이월드 인증키를 사용합니다.</small></label>
            <div id="personal-api-fields">
                <label for="personal-api-input">나의 인증키</label>
                <div class="personal-api-input-wrap"><input id="personal-api-input" type="password" autocomplete="off" spellcheck="false" placeholder="발급받은 인증키를 붙여넣으세요"><button type="button" id="personal-api-reveal" aria-label="인증키 표시" aria-pressed="false">${visibilityIcon(true)}</button></div>
                <div class="personal-api-tools"><button type="button" id="personal-api-check">연결 확인</button><p id="personal-api-status" role="status" aria-live="polite"></p></div>
            </div>
            <details><summary>인증키란? · 개인 키가 필요한 경우</summary><p>인증키는 브이월드의 지도와 주소 조회 서비스를 이용할 때 사용하는 식별키입니다. 개발자 인증키는 앱 사용자들이 함께 사용합니다.</p><p>개발자 인증키의 일일 지오코딩 API 호출 한도인 4만 회를 초과해 주소 검색·조회가 제한되면, 직접 발급받은 인증키를 등록하여 사용할 수 있습니다. 개인 키에도 이용 한도가 적용됩니다.</p></details>
            <details><summary>브이월드에서 발급받는 방법</summary><ol>
                <li>브이월드(<a href="https://www.vworld.kr/" target="_blank" rel="noopener noreferrer">https://www.vworld.kr/</a>)에 회원가입하고 로그인합니다.</li>
                <li>메뉴에서 '오픈API' - '인증키 발급' 선택 후 약관과 이용 조건을 확인합니다.</li>
                <li>서비스 URL에 <button type="button" id="personal-api-copy-url" aria-label="서비스 URL http://f-field.app/ 복사" title="복사하기">http://f-field.app/ <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg></button>를 입력합니다.<span id="personal-api-copy-status" role="status"></span></li>
                <li>나머지 요청 정보를 이용 환경에 맞게 입력하고 인증키를 발급받습니다.</li>
                <li>발급받은 키를 위 입력란에 붙여넣고 연결 확인 후 적용합니다.</li>
            </ol></details>
            <details><summary>등록한 인증키 보관 시 주의사항</summary><ul>
                <li>인증키는 현재 기기·브라우저에만 저장되며 앱의 개발자 서버나 프로젝트 백업에는 포함되지 않습니다.</li>
                <li>브라우저 사이트 데이터 삭제, 앱 삭제 또는 앱 데이터 삭제할 경우 저장된 키가 사라지므로 다시 입력해야 합니다.</li>
                <li>입력한 개인 인증키는 이 앱에서 활용하는 모든 브이월드 오픈 API의 요청에 사용되며, 오류가 발생해도 자동으로 개발자 키로 전환하지 않습니다.</li>
            </ul></details>
            <div class="personal-api-actions"><button value="cancel">취소</button><button type="button" id="personal-api-apply">적용</button></div>
        </form>`;
    document.body.appendChild(dialog);
    const input = dialog.querySelector('#personal-api-input');
    const status = dialog.querySelector('#personal-api-status');
    const check = dialog.querySelector('#personal-api-check');
    const toast = dialog.querySelector('#personal-api-copy-status');
    dialog.appendChild(toast);
    let toastTimer;
    const showToast = message => {
        clearTimeout(toastTimer);
        toast.textContent = message;
        toastTimer = setTimeout(() => { toast.textContent = ''; }, 2500);
    };
    const sections = [...dialog.querySelectorAll('details')];
    sections.forEach(section => section.querySelector('summary').addEventListener('click', event => {
        event.preventDefault();
        const open = !section.open;
        sections.forEach(other => { other.open = false; });
        section.open = open;
    }));
    const reveal = dialog.querySelector('#personal-api-reveal');
    const syncReveal = () => {
        const hidden = input.type === 'password';
        reveal.innerHTML = visibilityIcon(hidden);
        reveal.setAttribute('aria-label', hidden ? '인증키 표시' : '인증키 숨기기');
        reveal.setAttribute('aria-pressed', String(!hidden));
    };
    dialog.querySelector('#personal-api-copy-url').addEventListener('click', async () => {
        let copied = false;
        try { await navigator.clipboard.writeText('http://f-field.app/'); copied = true; }
        catch {
            const field = document.createElement('textarea');
            field.value = 'http://f-field.app/';
            field.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
            dialog.appendChild(field);
            field.select();
            try { copied = document.execCommand('copy'); } catch { /* Show manual-copy guidance below. */ }
            field.remove();
            dialog.querySelector('#personal-api-copy-url').focus();
        }
        if (dialog.open) showToast(copied ? '복사했습니다.' : '복사하지 못했습니다. 주소를 직접 입력해 주세요.');
    });
    const mode = () => dialog.querySelector('input[name="api-mode"]:checked').value;
    const sync = () => { dialog.querySelector('#personal-api-fields').hidden = mode() !== 'personal'; status.textContent = ''; };
    const summary = () => { document.getElementById('personal-api-key-summary').textContent = getPersonalApiKeySettings().mode === 'personal' ? '나의 인증키' : '개발자 인증키'; };
    let checkGeneration = 0;
    row.addEventListener('click', () => {
        const saved = getPersonalApiKeySettings();
        dialog.querySelector(`input[value="${saved.mode}"]`).checked = true;
        input.value = saved.key;
        input.type = 'password';
        syncReveal();
        sections.forEach(section => { section.open = false; });
        sync(); dialog.showModal();
    });
    dialog.querySelectorAll('[name="api-mode"]').forEach(radio => radio.addEventListener('change', () => { checkGeneration++; sync(); }));
    input.addEventListener('input', () => { checkGeneration++; status.textContent = ''; });
    dialog.addEventListener('close', () => { checkGeneration++; input.value = ''; clearTimeout(toastTimer); toast.textContent = ''; });
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.querySelector('#personal-api-reveal').addEventListener('click', event => {
        input.type = input.type === 'password' ? 'text' : 'password';
        syncReveal();
    });
    check.addEventListener('click', async () => {
        const key = input.value.trim();
        if (!key) { status.textContent = '인증키를 입력하세요.'; return; }
        const generation = ++checkGeneration;
        check.disabled = true; status.textContent = '주소 조회 연결을 확인하고 있습니다…';
        try {
            await checkKey(key);
            if (generation === checkGeneration) status.textContent = '주소 조회 연결을 확인했습니다. 적용을 누르면 저장됩니다.';
        } catch (error) {
            if (generation === checkGeneration) status.textContent = error.message;
        } finally { check.disabled = false; }
    });
    dialog.querySelector('#personal-api-apply').addEventListener('click', () => {
        try { savePersonalApiKeySettings(mode(), input.value); summary(); dialog.close(); }
        catch { showToast(mode() === 'personal' && !input.value.trim() ? '인증키를 입력하세요.' : '인증키를 저장하지 못했습니다. 브라우저 저장 공간 설정을 확인하세요.'); }
    });
    summary();
}

function checkKey(key) {
    return new Promise((resolve, reject) => {
        const callback = `personal_key_check_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
        const script = document.createElement('script');
        const cleanup = () => { clearTimeout(timer); script.remove(); delete window[callback]; };
        const fail = message => { cleanup(); reject(new Error(message)); };
        const timer = setTimeout(() => fail('응답 시간이 초과되었습니다. 네트워크 상태를 확인해 주세요.'), 12000);
        window[callback] = data => {
            if (data?.response?.status === 'OK') { cleanup(); resolve(); }
            else fail('인증키, 서비스 URL 등록 조건 또는 일일 호출 한도를 확인해 주세요.');
        };
        script.onerror = () => fail('연결에 실패했습니다. 네트워크 상태와 인증키를 확인해 주세요.');
        const params = new URLSearchParams({ service: 'address', request: 'getAddress', version: '2.0', crs: 'epsg:4326', point: '126.9780,37.5665', format: 'jsonp', type: 'PARCEL', key, callback });
        script.src = `https://api.vworld.kr/req/address?${params}`;
        document.head.appendChild(script);
    });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();

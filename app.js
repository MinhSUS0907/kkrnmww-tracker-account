(() => {
  const cfg = window.KKRNMWW_CONFIG || {};
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_URL.includes('YOUR_') && !cfg.SUPABASE_ANON_KEY.includes('YOUR_');
  const supabase = configured && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  const state = { accounts: [], unusableIds: new Set(), activeTab: 'all', search: '', currentPage: 1, pageSize: 20, user: null, selected: null, notes: [], editingNoteId: null, authMode: 'signin', channel: null };
  const ADMIN_USER_ID = 'd834285c-9fa0-4080-8b8e-c73d4cb5d8b1';
  const isAdmin = () => !!state.user && state.user.is_anonymous !== true && String(state.user.id) === ADMIN_USER_ID;
  const $ = (id) => document.getElementById(id);
  const els = {
    accountList: $('accountList'), emptyState: $('emptyState'), totalCount: $('totalCount'), notedCount: $('notedCount'),
    allTabCount: $('allTabCount'), notedTabCount: $('notedTabCount'), unusableTabCount: $('unusableTabCount'), resultsLabel: $('resultsLabel'), lastScan: $('lastScan'),
    scanStatus: $('scanStatus'), authOpenBtn: $('authOpenBtn'), userChip: $('userChip'), userEmail: $('userEmail'),
    userAvatar: $('userAvatar'), footerConnection: $('footerConnection'), detailOverlay: $('detailOverlay'), detailContent: $('detailContent'),
    detailTitle: $('detailTitle'), notesList: $('notesList'), detailNoteCount: $('detailNoteCount'), noteComposer: $('noteComposer'), noteLimitMessage: $('noteLimitMessage'),
    loginToNote: $('loginToNote'), noteInput: $('noteInput'), addNoteBtn: $('addNoteBtn'), authOverlay: $('authOverlay'),
    authForm: $('authForm'), authTitle: $('authTitle'), authMessage: $('authMessage'), authSubmit: $('authSubmit'), toast: $('toast')
  };
  const escapeHtml = (value='') => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const withTimeout = (promise, ms, label) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(label + ' quá thời gian chờ (' + Math.round(ms/1000) + ' giây).')), ms))]);
  const fmtDate = (value) => { if (!value) return 'Chưa rõ'; const d = new Date(value); return Number.isNaN(d.getTime()) ? 'Chưa rõ' : d.toLocaleString('vi-VN', { dateStyle:'medium', timeStyle:'short' }); };
  const fmtCreatedDate = (value) => { if (!value) return 'Chưa có dữ liệu'; const d = new Date(value); return Number.isNaN(d.getTime()) ? 'Chưa có dữ liệu' : d.toLocaleDateString('vi-VN', { timeZone:'UTC', day:'2-digit', month:'2-digit', year:'numeric' }); };
  function toast(message, error=false) { els.toast.textContent = message; els.toast.classList.toggle('error', error); els.toast.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => els.toast.classList.remove('show'), 3300); }
  function showOverlay(el) { el.style.display=''; el.classList.add('open'); el.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden'; }
  function hideOverlay(el) { el.classList.remove('open'); el.style.display='none'; el.setAttribute('aria-hidden','true'); if (!document.querySelector('.overlay.open')) { document.body.style.overflow=''; if (window.location.hash === '#' + el.id) history.replaceState(null, '', window.location.pathname + window.location.search); } }
  function initials(name='?') { return String(name).trim().charAt(0).toUpperCase() || '?'; }
  function noteCount(account) { return Number(account.note_count || 0); }
  function getDisplayName(user) {
    const metadata = user?.user_metadata || {};
    const name = String(metadata.display_name || metadata.full_name || metadata.name || '').trim();
    return name || (user?.id ? 'Member-' + String(user.id).slice(0,5) : 'Community member');
  }
  function noteAuthorName(note) {
    const savedName = String(note.author_name || '').trim();
    if (savedName) return savedName;
    if (state.user && String(note.created_by) === String(state.user.id)) return getDisplayName(state.user);
    return note.created_by ? 'Member-' + String(note.created_by).slice(0,5) : 'Community member';
  }

  function renderPagination(totalPages) {
    const pagination = $('pagination');
    if (!pagination) return;
    if (totalPages <= 1) {
      pagination.innerHTML = '';
      pagination.classList.add('hidden');
      return;
    }
    pagination.classList.remove('hidden');
    const pages = [];
    if (totalPages <= 7) {
      for (let page = 1; page <= totalPages; page++) pages.push(page);
    } else {
      pages.push(1);
      const first = Math.max(2, state.currentPage - 1);
      const last = Math.min(totalPages - 1, state.currentPage + 1);
      if (first > 2) pages.push('…');
      for (let page = first; page <= last; page++) pages.push(page);
      if (last < totalPages - 1) pages.push('…');
      pages.push(totalPages);
    }
    const pageButtons = pages.map(page => page === '…'
      ? '<span class="page-ellipsis">…</span>'
      : `<button type="button" class="page-button${page === state.currentPage ? ' active' : ''}" data-page="${page}" aria-label="Trang ${page}" aria-current="${page === state.currentPage ? 'page' : 'false'}">${page}</button>`
    ).join('');
    pagination.innerHTML = `
      <button type="button" class="page-button page-arrow" data-page="${state.currentPage - 1}" ${state.currentPage === 1 ? 'disabled' : ''} aria-label="Trang trước">‹</button>
      ${pageButtons}
      <button type="button" class="page-button page-arrow" data-page="${state.currentPage + 1}" ${state.currentPage === totalPages ? 'disabled' : ''} aria-label="Trang sau">›</button>
      <span class="page-summary">Trang ${state.currentPage} / ${totalPages}</span>`;
  }

  function renderAccounts() {
    const q = state.search.trim().toLowerCase();
    let filtered = state.accounts.filter(a => state.activeTab === 'noted'
      ? noteCount(a) > 0 && !state.unusableIds.has(String(a.roblox_user_id))
      : state.activeTab === 'unusable'
        ? state.unusableIds.has(String(a.roblox_user_id))
        : true);
    if (q) filtered = filtered.filter(a =>
      String(a.username || '').toLowerCase().includes(q) ||
      String(a.display_name || '').toLowerCase().includes(q) ||
      String(a.roblox_user_id).includes(q) ||
      (Array.isArray(a.account_notes) && a.account_notes.some(n => String(n.body || '').toLowerCase().includes(q)))
    );
    const usernameCollator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    filtered = [...filtered].sort((x, y) =>
      usernameCollator.compare(String(x.username || ''), String(y.username || ''))
    );
    els.totalCount.textContent = state.accounts.length.toLocaleString('vi-VN');
    const noted = state.accounts.filter(a => noteCount(a) > 0 && !state.unusableIds.has(String(a.roblox_user_id))).length;
    els.notedCount.textContent = noted.toLocaleString('vi-VN');
    els.allTabCount.textContent = state.accounts.length;
    els.notedTabCount.textContent = noted;
    if (els.unusableTabCount) els.unusableTabCount.textContent = state.unusableIds.size;

    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    state.currentPage = Math.min(Math.max(1, state.currentPage), totalPages);
    const startIndex = (state.currentPage - 1) * state.pageSize;
    const visibleAccounts = filtered.slice(startIndex, startIndex + state.pageSize);
    els.resultsLabel.textContent = filtered.length
      ? `${filtered.length} tài khoản phù hợp · Trang ${state.currentPage}/${totalPages}`
      : '0 tài khoản phù hợp';
    els.emptyState.classList.toggle('hidden', filtered.length !== 0);
    els.accountList.classList.toggle('hidden', filtered.length === 0);
    renderPagination(totalPages);
    if (!filtered.length) { els.accountList.innerHTML=''; return; }
    els.accountList.innerHTML = visibleAccounts.map(a => {
      const n = noteCount(a); const name = escapeHtml(a.username); const id = escapeHtml(a.roblox_user_id);
      const latestNote = Array.isArray(a.account_notes) && a.account_notes.length ? a.account_notes[0] : null;
      const unusable = state.unusableIds.has(String(a.roblox_user_id));
      const notePreview = latestNote
        ? `<div class="account-note-preview"><span>GHI CHÚ MỚI NHẤT · ${n}</span><p>${escapeHtml(latestNote.body || '')}</p></div>`
        : '<div class="account-note-preview empty">Chưa có ghi chú</div>';
      return `<article class="account-row">
        <div class="account-main"><div class="account-avatar">${escapeHtml(initials(a.username))}</div><div class="account-name"><strong>${name}</strong><small>${escapeHtml(a.display_name || 'Chưa có Display Name')}</small>${unusable ? '<small><span class="unusable-state">⚠ Tài khoản không sử dụng được</span></small>' : ''}<small>${n ? `<span class="account-note-state noted">▤ ${n} ghi chú</span>` : '<span class="account-note-state">○ Chưa có ghi chú</span>'}</small></div>${notePreview}</div>
        <div class="account-id"><small>ROBLOX USER ID</small>${id}</div>
        <div class="account-discovered"><small>PHÁT HIỆN</small>${fmtDate(a.first_seen_at)}</div>
        <div class="account-actions"><a class="profile-link" href="https://www.roblox.com/users/${encodeURIComponent(a.roblox_user_id)}/profile" target="_blank" rel="noopener noreferrer">Hồ sơ ↗</a><button class="mini-button" data-open-account="${id}">Chi tiết</button></div>
      </article>`;
    }).join('');
  }


  async function loadAccounts(showLoading=true) {
    if (!supabase) {
      els.footerConnection.textContent = 'Chưa cấu hình Supabase';
      els.scanStatus.textContent = 'Cần kết nối Supabase';
      els.accountList.innerHTML = `<div class="loading-state"><div style="font-size:25px;color:#a58aff;margin-bottom:8px">◈</div><strong>Website đã sẵn sàng phần giao diện</strong><p>Thêm URL và publishable key của Supabase trong file config.js để tải dữ liệu thật.</p></div>`;
      els.resultsLabel.textContent = 'Chưa kết nối cơ sở dữ liệu';
      els.emptyState.classList.add('hidden');
      return;
    }
    if (showLoading) els.accountList.innerHTML = '<div class="loading-state"><span class="spinner"></span><p>Đang tải tài khoản...</p></div>';
    const allRows = [];
    const pageSize = 1000;
    let offset = 0;
    while (true) {
      let response;
      try {
        response = await withTimeout(
          supabase.from('roblox_accounts')
            .select('roblox_user_id, username, display_name, roblox_created_at, first_seen_at, account_notes(id, body, author_name, created_by, created_at)')
            .order('first_seen_at',{ascending:false})
            .order('created_at',{ascending:false, foreignTable:'account_notes'})
            .range(offset, offset + pageSize - 1),
          15000,
          'Tải danh sách tài khoản'
        );
      } catch (requestError) {
        els.accountList.innerHTML = `<div class="loading-state">Không tải được dữ liệu: ${escapeHtml(requestError.message)}<p>Kiểm tra kết nối mạng hoặc Supabase rồi nhấn tải lại trang.</p></div>`;
        toast('Kết nối Supabase bị treo hoặc quá chậm.', true);
        return;
      }
      const { data, error } = response;
      if (error) {
        els.accountList.innerHTML = `<div class="loading-state">Không tải được dữ liệu: ${escapeHtml(error.message)}</div>`;
        toast('Không thể tải dữ liệu. Kiểm tra cấu hình Supabase.', true);
        return;
      }
      allRows.push(...(data || []));
      if (!data || data.length < pageSize) break;
      offset += pageSize;
    }
    state.accounts = allRows.map(a => ({...a, note_count: Array.isArray(a.account_notes) ? a.account_notes.length : 0}));
    await loadUnusableAccounts();
    renderAccounts();
    els.footerConnection.textContent = 'Đã kết nối Supabase';
    await loadLastScan();
  }

  async function loadUnusableAccounts() {
    if (!supabase) return;
    const { data, error } = await supabase.from('unusable_accounts').select('roblox_user_id');
    if (error) {
      console.error('Không tải được danh sách tài khoản không sử dụng được:', error);
      toast('Không tải được danh sách tài khoản không sử dụng được.', true);
      return;
    }
    state.unusableIds = new Set((data || []).map(row => String(row.roblox_user_id)));
    if (els.unusableTabCount) els.unusableTabCount.textContent = state.unusableIds.size;
  }

  function syncUnusableAction() {
    const wrap = $('unusableActionWrap');
    if (!wrap || !state.selected) return;
    if (!state.user || state.user.is_anonymous === true) {
      wrap.innerHTML = '<p>Chỉ tài khoản đã đăng ký và đăng nhập mới được đánh dấu tài khoản không sử dụng được.</p>';
      return;
    }
    const isUnusable = state.unusableIds.has(String(state.selected.roblox_user_id));
    wrap.innerHTML = `<button type="button" class="button ${isUnusable ? 'button-outline' : 'button-danger'}" id="toggleUnusableBtn">${isUnusable ? 'Bỏ đánh dấu không sử dụng được' : '⚠ Tài khoản không sử dụng được'}</button><p>${isUnusable ? 'Tài khoản này đang được cộng đồng đánh dấu.' : 'Chỉ đánh dấu khi bạn đã kiểm tra và xác nhận tài khoản không thể sử dụng.'}</p>`;
  }

  async function toggleUnusableAccount() {
    if (!supabase || !state.user || state.user.is_anonymous === true || !state.selected) {
      toast('Chỉ tài khoản đã đăng ký và đăng nhập mới được đánh dấu.', true);
      return;
    }
    const id = String(state.selected.roblox_user_id);
    const isMarked = state.unusableIds.has(id);
    const button = $('toggleUnusableBtn');
    if (button) { button.disabled = true; button.textContent = isMarked ? 'Đang gỡ đánh dấu...' : 'Đang lưu...'; }
    let removeQuery = supabase.from('unusable_accounts').delete().eq('roblox_user_id', id);
    if (!isAdmin()) removeQuery = removeQuery.eq('marked_by', state.user.id);
    const result = isMarked
      ? await removeQuery
      : await supabase.from('unusable_accounts').insert({ roblox_user_id: id, marked_by: state.user.id });
    if (result.error) {
      if (button) { button.disabled = false; button.textContent = isMarked ? 'Bỏ đánh dấu không sử dụng được' : 'Tài khoản không sử dụng được'; }
      toast(result.error.code === '23505' ? 'Tài khoản này đã được đánh dấu.' : 'Không thể cập nhật trạng thái: ' + result.error.message, true);
      return;
    }
    if (isMarked) state.unusableIds.delete(id); else state.unusableIds.add(id);
    renderAccounts();
    await openAccount(id);
    toast(isMarked ? 'Đã gỡ đánh dấu tài khoản.' : 'Đã đánh dấu tài khoản không sử dụng được.');
  }

  async function loadLastScan() {
    if (!supabase) return;
    const { data, error } = await supabase.from('scan_state').select('last_run_at,status,accounts_found,pages_scanned,error_message').eq('id',1).maybeSingle();
    if (error || !data) {
      els.lastScan.textContent = 'Chưa có dữ liệu';
      els.scanStatus.textContent = error ? 'Không đọc được trạng thái quét' : 'Chưa có lần quét nào';
      return;
    }
    els.lastScan.textContent = data.last_run_at ? fmtDate(data.last_run_at) : 'Chưa có dữ liệu';
    const labels = {pending:'Đang chờ quét',running:'Đang quét...',success:`Hoàn tất · Đã ghi nhận ${Number(data.accounts_found||0).toLocaleString('vi-VN')} tài khoản`,error:'Lần quét gần nhất gặp lỗi'};
    els.scanStatus.textContent = labels[data.status] || 'Chưa có trạng thái';
    if (data.error_message) els.scanStatus.textContent += ' · ' + data.error_message;
  }

  async function runScan() {
    if (!supabase) { toast('Chưa kết nối Supabase.', true); return; }
    const btn = $('scanNowBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Đang quét...'; }
    els.scanStatus.textContent = 'Đang yêu cầu quét Roblox...';
    try {
      const { data, error } = await supabase.functions.invoke('scan-roblox', { body: {} });
      if (error) {
        let detail = error.message || 'Lỗi không xác định';
        if (error.context && typeof error.context.json === 'function') {
          try {
            const payload = await error.context.json();
            detail = payload.error || payload.message || JSON.stringify(payload);
          } catch (_) {}
        }
        toast('Không thể chạy quét: ' + detail, true);
        await loadLastScan();
        return;
      }
      if (data?.cooldown) {
        toast(data.message || 'Bạn cần chờ ít nhất 25 phút giữa hai lần quét.', true);
      } else if (data?.error) {
        toast(data.error, true);
      } else {
        toast(data?.message
          ? `Quét xong: ${Number(data?.matching_accounts ?? 0)} tài khoản, ${Number(data?.pages_scanned ?? 0)} trang. ${data.message}`
          : `Quét hoàn tất: ${Number(data?.matching_accounts ?? data?.accounts_found ?? 0)} tài khoản được ghi nhận.`,
          data?.complete === false);
      }
      await loadAccounts(false);
      await loadLastScan();
    } catch (scanError) {
      toast('Lỗi khi gọi chức năng quét: ' + (scanError?.message || String(scanError)), true);
      await loadLastScan();
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<span>⟳</span> Quét ngay'; }
    }
  }

  async function loadAuth() {
    if (!supabase) return;
    try {
      const { data, error } = await withTimeout(supabase.auth.getSession(), 8000, 'Kiểm tra đăng nhập');
      if (error) throw error;
      setUser(data?.session?.user || null);
    } catch (error) {
      console.error('Không đọc được phiên đăng nhập:', error);
      setUser(null);
      toast('Không kiểm tra được phiên đăng nhập. Bạn vẫn có thể xem dữ liệu.', true);
    }
    // Đăng ký listener riêng; lỗi xác thực không được chặn việc tải danh sách tài khoản.
    try {
      supabase.auth.onAuthStateChange((event, sessionNow) => {
        setUser(sessionNow?.user || null);
        if (event === 'SIGNED_IN') hideOverlay(els.authOverlay);
      });
    } catch (error) {
      console.error('Không thể đăng ký listener xác thực:', error);
    }
  }
  function setUser(user) {
    state.user = user;
    els.authOpenBtn.classList.toggle('hidden', !!user);
    els.userChip.classList.toggle('hidden', !user);
    const displayName = user ? getDisplayName(user) : '';
    els.userEmail.textContent = displayName;
    els.userAvatar.textContent = initials(displayName || 'U');
    syncNoteComposer();
    syncUnusableAction();
  }

  function syncNoteComposer() {
    const alreadyNoted = !!state.user && !!state.selected && state.notes.some(n => String(n.created_by) === String(state.user.id));
    els.noteComposer.classList.toggle('hidden', !state.user || alreadyNoted);
    els.loginToNote.classList.toggle('hidden', !!state.user);
    if (els.noteLimitMessage) els.noteLimitMessage.classList.toggle('hidden', !alreadyNoted);
  }

  async function openAccount(userId) {
    const account = state.accounts.find(a => String(a.roblox_user_id) === String(userId));
    if (!account) return;
    state.selected = account;
    els.detailTitle.textContent = account.username;
    const created = account.roblox_created_at ? fmtCreatedDate(account.roblox_created_at) : 'Đang tải ngày tạo...';
    els.detailContent.innerHTML = `<div class="detail-identity"><div class="detail-avatar">${escapeHtml(initials(account.username))}</div><div><h4>${escapeHtml(account.username)}</h4><p>Roblox account · ID ${escapeHtml(account.roblox_user_id)}</p></div></div><div class="detail-grid"><div class="detail-cell"><small>ROBLOX USER ID</small><strong>${escapeHtml(account.roblox_user_id)}</strong></div><div class="detail-cell"><small>NGÀY PHÁT HIỆN</small><strong>${fmtDate(account.first_seen_at)}</strong></div><div class="detail-cell"><small>NGÀY TẠO TÀI KHOẢN</small><strong id="createdDateValue">${created}</strong></div><div class="detail-cell"><small>TRẠNG THÁI</small><strong>${noteCount(account) ? 'Đã ghi chú' : 'Chưa ghi chú'}</strong></div></div><a class="detail-profile" href="https://www.roblox.com/users/${encodeURIComponent(account.roblox_user_id)}/profile" target="_blank" rel="noopener noreferrer">Mở hồ sơ Roblox ↗</a><div class="unusable-action-wrap" id="unusableActionWrap"></div>`;
    syncUnusableAction();
    els.noteInput.value = '';
    els.notesList.innerHTML = '<div class="no-notes">Đang tải ghi chú...</div>';
    showOverlay(els.detailOverlay);
    if (!account.roblox_created_at) loadCreatedDate(account);
    await loadNotes(account.roblox_user_id);
  }

  async function loadCreatedDate(account) {
    const userId = String(account.roblox_user_id);
    const target = $('createdDateValue');
    if (!target || !supabase || !userId) return;
    target.textContent = 'Đang tải ngày tạo...';
    const { data, error } = await supabase.functions.invoke('scan-roblox', {
      body: { action: 'fetch_created_date', user_id: userId }
    });
    if (!state.selected || String(state.selected.roblox_user_id) !== userId) return;
    const value = data?.roblox_created_at;
    if (error || !data?.ok || !value) {
      target.textContent = 'Không thể tải ngày tạo';
      return;
    }
    account.roblox_created_at = value;
    state.selected.roblox_created_at = value;
    target.textContent = fmtCreatedDate(value);
  }

  async function loadNotes(userId) {
    if (!supabase) { els.notesList.innerHTML='<div class="no-notes">Kết nối Supabase để xem ghi chú.</div>'; return; }
    const { data, error } = await supabase.from('account_notes').select('id, body, author_name, created_by, created_at').eq('roblox_user_id',userId).order('created_at',{ascending:false}).limit(100);
    if (error) { els.notesList.innerHTML='<div class="no-notes">Không thể tải ghi chú.</div>'; return; }
    state.notes = data || [];
    syncNoteComposer();
    els.detailNoteCount.textContent = `${state.notes.length} NOTES`;
    els.notesList.innerHTML = state.notes.length ? state.notes.map(n => {
      const isOwner = !!state.user && String(n.created_by) === String(state.user.id);
      const canManage = isOwner || isAdmin();
      const isEditing = canManage && state.editingNoteId === n.id;
      return `<article class="note-item"><div class="note-item-head"><span class="note-author">${escapeHtml(noteAuthorName(n))}</span><div class="note-meta"><span class="note-date">${fmtDate(n.created_at)}</span>${canManage && !isEditing ? `<button type="button" class="note-edit" data-edit-note="${escapeHtml(n.id)}" aria-label="Chỉnh sửa ghi chú">Sửa</button><button type="button" class="note-delete" data-delete-note="${escapeHtml(n.id)}" aria-label="Xóa ghi chú">Xóa</button>` : ''}</div></div>${isEditing ? `<div class="note-edit-form"><textarea class="note-edit-input" data-note-editor="${escapeHtml(n.id)}" maxlength="2000">${escapeHtml(n.body)}</textarea><div class="note-edit-actions"><button type="button" class="note-edit-cancel" data-cancel-edit="${escapeHtml(n.id)}">Hủy</button><button type="button" class="note-edit-save" data-save-edit="${escapeHtml(n.id)}">Lưu thay đổi</button></div></div>` : `<div class="note-body">${escapeHtml(n.body)}</div>`}</article>`;
    }).join('') : '<div class="no-notes">Chưa có ghi chú. Hãy là người đóng góp đầu tiên.</div>';
  }

  async function saveNoteEdit(noteId, button) {
    if (!supabase || !state.user || !noteId) return;
    const note = state.notes.find(n => String(n.id) === String(noteId));
    if (!note || (String(note.created_by) !== String(state.user.id) && !isAdmin())) {
      toast('Bạn không có quyền chỉnh sửa ghi chú này.', true);
      return;
    }
    const editor = els.notesList.querySelector(`[data-note-editor="${CSS.escape(String(noteId))}"]`);
    const body = editor?.value.trim() || '';
    if (body.length < 3 || body.length > 2000) {
      toast('Ghi chú cần từ 3 đến 2000 ký tự.', true);
      return;
    }
    button.disabled = true;
    button.textContent = 'Đang lưu...';
    const { data, error } = await supabase.from('account_notes')
      .update({ body })
      .eq('id', noteId)
      .select('id, body, author_name, created_by, created_at')
      .maybeSingle();
    if (error || !data) {
      button.disabled = false;
      button.textContent = 'Lưu thay đổi';
      toast(error ? 'Không thể lưu chỉnh sửa: ' + error.message : 'Bạn chỉ có thể chỉnh sửa ghi chú do mình đăng.', true);
      return;
    }
    state.editingNoteId = null;
    toast('Đã cập nhật ghi chú.');
    await loadNotes(state.selected.roblox_user_id);
    await loadAccounts(false);
    state.selected = state.accounts.find(x => String(x.roblox_user_id) === String(state.selected.roblox_user_id)) || state.selected;
  }

  async function deleteNote(noteId, button) {
    if (!supabase || !state.user || !noteId) return;
    button.disabled = true;
    button.textContent = 'Đang xóa...';
    const { data, error } = await supabase.from('account_notes')
      .delete()
      .eq('id', noteId)
      .select('id')
      .maybeSingle();
    if (error || !data) {
      button.disabled = false;
      button.textContent = 'Xóa';
      toast(error ? `Không xóa được ghi chú: ${error.message}` : 'Bạn chỉ có thể xóa ghi chú do mình đăng.', true);
      return false;
    }
    toast('Đã xóa ghi chú.');
    if (state.selected) await loadNotes(state.selected.roblox_user_id);
    await loadAccounts(false);
    return true;
  }

  async function addNote() {
    if (!supabase || !state.user || !state.selected) return;
    if (state.notes.some(n => String(n.created_by) === String(state.user.id))) {
      syncNoteComposer();
      toast('Bạn đã ghi chú tài khoản này rồi. Mỗi người chỉ được ghi chú một lần.', true);
      return;
    }
    const body = els.noteInput.value.trim();
    if (body.length < 3) { toast('Ghi chú cần ít nhất 3 ký tự.', true); return; }
    els.addNoteBtn.disabled = true; els.addNoteBtn.textContent = 'Đang đăng...';
    const { error } = await supabase.from('account_notes').insert({ roblox_user_id: state.selected.roblox_user_id, created_by: state.user.id, author_name: getDisplayName(state.user), body });
    els.addNoteBtn.disabled = false; els.addNoteBtn.innerHTML = 'Đăng ghi chú <span>↗</span>';
    if (error) {
      if (error.code === '23505') await loadNotes(state.selected.roblox_user_id);
      toast('Mỗi người chỉ được đăng một ghi chú cho mỗi tài khoản Roblox.', true);
      return;
    }
    els.noteInput.value = '';
    toast('Đã thêm ghi chú vào cơ sở dữ liệu chung.');
    await loadNotes(state.selected.roblox_user_id);
    await loadAccounts(false);
    state.selected = state.accounts.find(a => String(a.roblox_user_id) === String(state.selected.roblox_user_id)) || state.selected;
  }

  function openAuth(mode='signin') { setAuthMode(mode); els.authMessage.textContent=''; showOverlay(els.authOverlay); }
  function setAuthMode(mode) {
    state.authMode = mode;
    document.querySelectorAll('.auth-mode').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
    els.authTitle.textContent = mode === 'signin' ? 'Welcome back.' : 'Join the network.';
    els.authSubmit.innerHTML = mode === 'signin' ? 'Đăng nhập <span>↗</span>' : 'Tạo tài khoản <span>↗</span>';
    $('passwordInput').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
    const nameField = $('signupNameField');
    const nameInput = $('displayNameInput');
    if (nameField) nameField.classList.toggle('hidden', mode !== 'signup');
    if (nameInput) {
      nameInput.required = mode === 'signup';
      if (mode === 'signin') nameInput.value = '';
    }
  }
  async function handleAuth(e) {
    e.preventDefault();
    if (!supabase) { els.authMessage.textContent='Chưa kết nối được Supabase. Kiểm tra config.js.'; els.authMessage.style.color='#ff91a5'; return; }
    const email = $('emailInput').value.trim().toLowerCase();
    const password = $('passwordInput').value;
    const displayName = $('displayNameInput').value.trim();
    if (!email || password.length < 6) {
      els.authMessage.textContent='Vui lòng nhập email hợp lệ và mật khẩu ít nhất 6 ký tự.';
      els.authMessage.style.color='#ff91a5';
      return;
    }
    const mode = state.authMode;
    if (mode === 'signup' && (displayName.length < 2 || displayName.length > 32)) {
      els.authMessage.textContent = 'Tên hiển thị cần từ 2 đến 32 ký tự.';
      els.authMessage.style.color = '#ff91a5';
      return;
    }
    els.authSubmit.disabled = true;
    els.authMessage.textContent = mode === 'signup' ? 'Đang tạo tài khoản...' : 'Đang đăng nhập...';
    els.authMessage.style.color = '';
    try {
      const result = mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: {
            data: { display_name: displayName },
            emailRedirectTo: 'https://minhsus0907.github.io/kkrnmww-tracker-account/'
          } });
      if (result.error) throw result.error;

      // Supabase có thể trả về user với identities rỗng khi email đã tồn tại
      // (để tránh tiết lộ email nào đã đăng ký khi bật xác nhận email).
      if (mode === 'signup' && result.data.user &&
          Array.isArray(result.data.user.identities) &&
          result.data.user.identities.length === 0) {
        els.authMessage.textContent = 'Email này đã được đăng ký. Vui lòng chuyển sang mục Đăng nhập.';
        els.authMessage.style.color = '#ff91a5';
        return;
      }

      els.authMessage.style.color = '#75dcb1';
      if (mode === 'signup' && !result.data.session) {
        els.authMessage.textContent = 'Đã gửi yêu cầu đăng ký. Hãy kiểm tra hộp thư email (kể cả Spam) để xác nhận tài khoản.';
      } else {
        els.authMessage.textContent = mode === 'signup' ? 'Tạo tài khoản và đăng nhập thành công.' : 'Đăng nhập thành công.';
        setUser(result.data.user || result.data.session?.user || null);
        setTimeout(() => hideOverlay(els.authOverlay), 900);
      }
    } catch (error) {
      console.error('Auth error:', error);
      const rawMessage = String(error?.message || '');
      const errorCode = String(error?.code || '');
      const status = Number(error?.status || error?.statusCode || 0);
      let message;
      if (/over_email_send_rate_limit|email rate limit exceeded/i.test(rawMessage) || errorCode === 'over_email_send_rate_limit' || status === 429) {
        message = 'Supabase đang giới hạn gửi email xác nhận. Vui lòng ngừng thử đăng ký liên tục và chờ giới hạn được đặt lại rồi thử lại. Tài khoản chỉ được tạo khi Supabase xác nhận yêu cầu thành công.';
      } else if (/already registered|user already exists|already been registered/i.test(rawMessage)) {
        message = 'Email này đã được đăng ký. Vui lòng chuyển sang mục Đăng nhập.';
      } else {
        message = rawMessage || 'Không thể kết nối máy chủ xác thực.';
      }
      els.authMessage.textContent = message;
      els.authMessage.style.color = '#ff91a5';
    } finally {
      els.authSubmit.disabled = false;
    }
  }

  function bindEvents() {
    // Gắn xử lý đóng trước các sự kiện khác để luôn hoạt động kể cả khi phần khác gặp lỗi.
    document.addEventListener('click', (e) => {
      const close = e.target.closest('[data-close]');
      if (close) {
        e.preventDefault();
        const target = $(close.dataset.close);
        if (target) hideOverlay(target);
      }
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        hideOverlay(els.detailOverlay);
        hideOverlay(els.authOverlay);
      }
    }, true);
    els.authOpenBtn.addEventListener('click',()=>{openAuth('signin');});
    $('noteLoginBtn').addEventListener('click',()=>{hideOverlay(els.detailOverlay);openAuth('signin');});
    $('logoutBtn').addEventListener('click',()=>{showOverlay($('logoutConfirmOverlay'));});
    $('cancelLogoutBtn').addEventListener('click',()=>hideOverlay($('logoutConfirmOverlay')));
    $('cancelDeleteNoteBtn').addEventListener('click',()=>hideOverlay($('deleteNoteConfirmOverlay')));
    $('confirmDeleteNoteBtn').addEventListener('click',async()=>{
      const noteId=state.pendingDeleteNoteId;
      if(!noteId) return;
      const noteButton=els.notesList.querySelector('[data-delete-note="'+CSS.escape(String(noteId))+'"]');
      if(!noteButton){hideOverlay($('deleteNoteConfirmOverlay'));state.pendingDeleteNoteId=null;return;}
      const confirmButton=$('confirmDeleteNoteBtn');
      confirmButton.disabled=true;
      confirmButton.textContent='Đang xóa...';
      try {
        const deleted=await deleteNote(noteId,noteButton);
        if(deleted) {
          hideOverlay($('deleteNoteConfirmOverlay'));
          state.pendingDeleteNoteId=null;
        }
      } finally {
        confirmButton.disabled=false;
        confirmButton.textContent='Xóa ghi chú';
      }
    });
    $('confirmLogoutBtn').addEventListener('click',async()=>{
      const button=$('confirmLogoutBtn');
      if(!supabase){toast('Không thể kết nối xác thực. Vui lòng thử lại.',true);return;}
      button.disabled=true;
      button.textContent='Đang đăng xuất...';
      try {
        const {error}=await supabase.auth.signOut();
        if(error) throw error;
        hideOverlay($('logoutConfirmOverlay'));
        toast('Đã đăng xuất.');
      } catch(error) {
        toast(error.message || 'Không thể đăng xuất. Vui lòng thử lại.',true);
      } finally {
        button.disabled=false;
        button.textContent='Đăng xuất';
      }
    });
    $('refreshBtn').addEventListener('click',()=>loadAccounts());
    if ($('scanNowBtn')) $('scanNowBtn').addEventListener('click',runScan);
    $('searchInput').addEventListener('input',e=>{state.search=e.target.value;state.currentPage=1;renderAccounts();});
    $('clearSearchBtn').addEventListener('click',()=>{$('searchInput').value='';state.search='';state.currentPage=1;renderAccounts();});
    document.querySelectorAll('.tab').forEach(btn=>btn.addEventListener('click',()=>{state.activeTab=btn.dataset.tab;state.currentPage=1;document.querySelectorAll('.tab').forEach(b=>{b.classList.toggle('active',b===btn);b.setAttribute('aria-selected',b===btn?'true':'false');});renderAccounts();}));
    els.accountList.addEventListener('click',e=>{const btn=e.target.closest('[data-open-account]');if(btn)openAccount(btn.dataset.openAccount);});
    $('pagination').addEventListener('click',e=>{
      const button=e.target.closest('[data-page]');
      if(!button || button.disabled) return;
      const nextPage=Number(button.dataset.page);
      if(!Number.isInteger(nextPage) || nextPage<1) return;
      state.currentPage=nextPage;
      renderAccounts();
      $('accountList').scrollIntoView({behavior:'smooth',block:'start'});
    });
    els.addNoteBtn.addEventListener('click',addNote);
    els.detailContent.addEventListener('click', e => { if (e.target.closest('#toggleUnusableBtn')) toggleUnusableAccount(); });
    els.notesList.addEventListener('click', e => {
      const editButton = e.target.closest('[data-edit-note]');
      if (editButton) {
        state.editingNoteId = editButton.dataset.editNote;
        const note = state.notes.find(n => String(n.id) === String(state.editingNoteId));
        if (note) {
          const owner = !!state.user && String(note.created_by) === String(state.user.id);
          if (owner || isAdmin()) loadNotes(state.selected.roblox_user_id);
        }
        return;
      }
      const cancelButton = e.target.closest('[data-cancel-edit]');
      if (cancelButton) {
        state.editingNoteId = null;
        loadNotes(state.selected.roblox_user_id);
        return;
      }
      const saveButton = e.target.closest('[data-save-edit]');
      if (saveButton) { saveNoteEdit(saveButton.dataset.saveEdit, saveButton); return; }
      const button = e.target.closest('[data-delete-note]');
      if (button) {
        state.pendingDeleteNoteId = button.dataset.deleteNote;
        showOverlay($('deleteNoteConfirmOverlay'));
      }
    });
    // Close buttons are handled by the delegated listener at the start of bindEvents.
    [els.detailOverlay,els.authOverlay,$('logoutConfirmOverlay'),$('deleteNoteConfirmOverlay')].forEach(overlay=>overlay.addEventListener('click',e=>{if(e.target===overlay)hideOverlay(overlay);}));
    document.querySelectorAll('.auth-mode').forEach(btn=>btn.addEventListener('click',()=>setAuthMode(btn.dataset.mode)));
    els.authForm.addEventListener('submit',handleAuth);
    document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('searchInput').focus();}if(e.key==='Escape'){hideOverlay(els.detailOverlay);hideOverlay(els.authOverlay);hideOverlay($('logoutConfirmOverlay'));hideOverlay($('deleteNoteConfirmOverlay'));}});
  }

  async function init() {
    bindEvents();
    if (!supabase) {
      setUser(null);
      await loadAccounts();
      return;
    }
    // Không để lỗi Auth hoặc Realtime làm trang kẹt ở trạng thái "Đang tải".
    await loadAuth();
    await loadAccounts().catch(error => {
      console.error('Lỗi khởi tạo danh sách tài khoản:', error);
      els.accountList.innerHTML = '<div class="loading-state">Không thể tải dữ liệu. Vui lòng thử nút Làm mới.</div>';
    });
    try {
      state.channel = supabase.channel('kk-rn-mww-live')
        .on('postgres_changes',{event:'*',schema:'public',table:'roblox_accounts'},()=>loadAccounts(false))
        .on('postgres_changes',{event:'*',schema:'public',table:'unusable_accounts'},async()=>{ await loadUnusableAccounts(); renderAccounts(); if (state.selected) await openAccount(state.selected.roblox_user_id); })
        .on('postgres_changes',{event:'*',schema:'public',table:'unusable_accounts'},async()=>{ await loadUnusableAccounts(); renderAccounts(); if (state.selected) await openAccount(state.selected.roblox_user_id); })
        .on('postgres_changes',{event:'*',schema:'public',table:'account_notes'},async(payload)=>{
          await loadAccounts(false);
          if (state.selected && (!payload.new?.roblox_user_id || String(payload.new.roblox_user_id)===String(state.selected.roblox_user_id))) await loadNotes(state.selected.roblox_user_id);
        }).subscribe();
    } catch (error) {
      console.error('Realtime chưa kết nối:', error);
      // Tải dữ liệu thủ công vẫn hoạt động bình thường.
    }
  }
  init();
})();

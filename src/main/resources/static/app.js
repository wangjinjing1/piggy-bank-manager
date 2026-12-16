const api = async (url, options = {}) => {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { ...options, headers });
  const json = await res.json();
  if (!json.success) throw new Error(json.message || '请求失败');
  return json.data;
};

const queryString = (query) => new URLSearchParams(Object.entries(query).filter(([, value]) => value)).toString();
const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const pad2 = (value) => String(value).padStart(2, '0');
const formatDateValue = (value) => {
  if (!value) return '';
  const text = String(value).slice(0, 10);
  const match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return value;
  return `${match[1]}年${pad2(match[2])}月${pad2(match[3])}日`;
};
const formatDateTimeValue = (value) => {
  if (!value) return '';
  const text = String(value).replace('T', ' ');
  const date = formatDateValue(text.slice(0, 10));
  const time = text.slice(11, 19);
  return time ? `${date} ${time}` : date;
};

// 单页应用的全部状态和页面动作都集中在这里，方便排查前端交互问题。
const iconPaths = {
  ledger: ['M5 3h14v18H5z', 'M8 7h8M8 11h8M8 15h5'],
  borrow: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6M8 12h8M8 16h5'],
  overdue: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M12 7v6M12 17h.01'],
  deposit: ['M20 6c0 2-16 2-16 0s16-2 16 0', 'M4 6v12c0 3 16 3 16 0V6M4 10c0 3 16 3 16 0M4 14c0 3 16 3 16 0'],
  report: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6M8 17v-3M12 17v-6M16 17v-4'],
  settings: ['M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z', 'M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0'],
  user: ['M16 7a4 4 0 1 0-8 0 4 4 0 0 0 8 0', 'M4 21v-3a8 8 0 0 1 16 0v3'],
  shield: ['M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7z', 'M12 8v7M12 18h.01'],
  logout: ['M9 4H4v16h5M13 7l5 5-5 5M8 12h12'],
  chevron: ['m6 9 6 6 6-6'],
  plus: ['M12 5v14M5 12h14'],
  link: ['M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-2 2', 'M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-2'],
  sort: ['M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4'],
  more: ['M5 12h.01M12 12h.01M19 12h.01']
};
const AppIcon = {
  props: ['name'],
  computed: { paths() { return iconPaths[this.name] || []; } },
  template: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path v-for="(path, index) in paths" :key="index" :d="path" /></svg>'
};
Vue.createApp({
  components: { AppIcon },
  data() {
    const today = new Date().toISOString().slice(0, 10);
    return {
      token: localStorage.getItem('token') || '',
      me: JSON.parse(localStorage.getItem('me') || '{}'),
      view: 'borrow',
      settingsOpen: !window.matchMedia('(max-width: 760px)').matches,
      titles: { borrow: '借账单', overdue: '逾期借条', deposit: '存账单', report: '统计导出', users: '用户管理', blacklist: 'IP 黑名单' },
      error: '',
      showMessage: false, messageTitle: '', messageText: '', messageCopyText: '',
      loginForm: { username: '', password: '' },
      borrows: [], overdueGroups: [], deposits: [], users: [], blacklists: [],
      pageSizeOptions: PAGE_SIZE_OPTIONS,
      borrowPage: { page: 1, size: DEFAULT_PAGE_SIZE, total: 0 },
      depositPage: { page: 1, size: DEFAULT_PAGE_SIZE, total: 0 },
      borrowQuery: { borrowerName: '', phone: '', email: '', borrowStartDate: '', borrowEndDate: '', dueStartDate: '', dueEndDate: '', page: 1, size: DEFAULT_PAGE_SIZE },
      depositQuery: { depositorName: '', bank: '', depositStartDate: '', depositEndDate: '', dueStartDate: '', dueEndDate: '', page: 1, size: DEFAULT_PAGE_SIZE },
      showBorrow: false, showDeposit: false, showUser: false, showRepay: false, showWithdraw: false, showDetail: false,
      activeBill: null,
      detailType: 'BORROW',
      detailPage: 1,
      detail: {},
      detailParent: null,
      borrowForm: { id: null, ownerUserId: null, borrowerName: '', status: 'NORMAL', phone: '', email: '', amount: null, borrowDate: today, dueDate: '9999-12-31', remark: '' },
      repayForm: { amount: null, repaymentDate: today, remark: '' },
      depositForm: { id: null, ownerUserId: null, depositorName: '', billType: 'DEPOSIT', amount: null, bank: '', depositDate: today, dueDate: '9999-12-31', status: 'NORMAL', remark: '' },
      withdrawForm: { depositorName: '', amount: null, withdrawalDate: today, remark: '' },
      userForm: { userId: null, username: '', password: '', email: '', role: 'USER' },
      reportQuery: { type: 'BORROW', startDate: '', endDate: '9999-12-31', name: '', page: 1, size: 10 },
      report: { total: 0, groups: { items: [], total: 0, page: 1, size: 10 } }
    };
  },
  async mounted() {
    document.addEventListener('click', this.closeRowMenus);
    if (this.token) await this.refresh();
  },
  beforeUnmount() { document.removeEventListener('click', this.closeRowMenus); },
  computed: {
    pageDescription() {
      return { borrow: '管理借款记录与还款进度', overdue: '跟进逾期借款与邮件提醒', deposit: '管理存款、取款与账户余额', report: '按借款人或存款人汇总并导出账单', users: '管理系统用户与访问角色', blacklist: '管理受限 IP 与访问安全' }[this.view];
    },
    detailTitle() {
      if (this.detailType === 'DEPOSIT') return '存账单详情';
      return '借账单详情';
    },
    detailPageData() {
      return this.detail.repayments || this.detail.withdrawals || this.detail.records || { items: [], total: 0, size: 10 };
    },
    showReportBorrowActions() {
      return this.detail.isReportDetail && this.detailType === 'BORROW';
    },
    detailTableColspan() {
      if (this.showReportBorrowActions) return 6;
      return this.detail.repayments ? 5 : 4;
    },
    detailAmountLabel() {
      return this.showReportBorrowActions ? '还款总金额' : '金额';
    },
    detailRecords() {
      const rows = this.detailPageData.items || [];
      return rows.map((row) => ({
        ...row,
        amount: row.amount || row.remainingAmount || 0,
        paidAmount: row.paidAmount || 0,
        repaymentDate: row.repaymentDate || row.borrowDate || row.depositDate,
        withdrawalDate: row.withdrawalDate,
        remark: row.remark || row.bank || row.email || ''
      }));
    }
  },
  methods: {
    closeRowMenus(event) {
      document.querySelectorAll('.row-more[open]').forEach((menu) => {
        if (!menu.contains(event.target)) menu.open = false;
      });
    },
    async run(fn) {
      this.error = '';
      try { return await fn(); } catch (e) { this.error = e.message; this.openMessage('提示', e.message || '操作失败'); }
    },
    async login() {
      await this.run(async () => {
        const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify(this.loginForm) });
        this.token = data.token; this.me = data;
        localStorage.setItem('token', data.token); localStorage.setItem('me', JSON.stringify(data));
        this.resetListState();
        await this.refresh();
      });
    },
    logout() { localStorage.clear(); this.token = ''; this.me = {}; this.resetListState(); },
    async refresh() { await Promise.all([this.loadBorrows(), this.loadDeposits()]); },
    async ensureUsersForAdmin() {
      if (this.me.role === 'ADMIN' && this.users.length === 0) {
        this.users = await api('/api/users');
      }
    },
    async loadBorrows() {
      await this.ensureUsersForAdmin();
      const data = await api(`/api/borrows?${queryString(this.borrowQuery)}`);
      this.borrowPage = { page: data.page, size: data.size, total: data.total };
      this.borrows = data.items || [];
    },
    async loadOverdue() { this.overdueGroups = await api('/api/borrows/overdue'); },
    async loadDeposits() {
      await this.ensureUsersForAdmin();
      const data = await api(`/api/deposits?${queryString(this.depositQuery)}`);
      this.depositPage = { page: data.page, size: data.size, total: data.total };
      this.deposits = data.items || [];
    },
    async loadUsers() { this.users = await api('/api/users'); },
    async loadBlacklist() { this.blacklists = await api('/api/security/blacklist'); },
    async resetBorrowQuery() {
      this.borrowQuery = { borrowerName: '', phone: '', email: '', borrowStartDate: '', borrowEndDate: '', dueStartDate: '', dueEndDate: '', page: 1, size: this.borrowQuery.size || DEFAULT_PAGE_SIZE };
      await this.loadBorrows();
    },
    async resetDepositQuery() {
      this.depositQuery = { depositorName: '', bank: '', depositStartDate: '', depositEndDate: '', dueStartDate: '', dueEndDate: '', page: 1, size: this.depositQuery.size || DEFAULT_PAGE_SIZE };
      await this.loadDeposits();
    },
    async changeBorrowPage(delta) {
      const next = this.borrowQuery.page + delta;
      if (next < 1 || next > this.pageCount(this.borrowPage.total, this.borrowQuery.size)) return;
      this.borrowQuery.page = next;
      await this.loadBorrows();
    },
    async changeBorrowSize() {
      this.borrowQuery.page = 1;
      await this.loadBorrows();
    },
    async changeDepositPage(delta) {
      const next = this.depositQuery.page + delta;
      if (next < 1 || next > this.pageCount(this.depositPage.total, this.depositQuery.size)) return;
      this.depositQuery.page = next;
      await this.loadDeposits();
    },
    async changeDepositSize() {
      this.depositQuery.page = 1;
      await this.loadDeposits();
    },
    openBorrow(borrow) {
      const today = new Date().toISOString().slice(0, 10);
      this.borrowForm = borrow
        ? {
            id: borrow.id,
            ownerUserId: borrow.ownerUserId,
            borrowerName: borrow.borrowerName,
            status: borrow.status,
            phone: borrow.phone,
            email: borrow.email,
            amount: borrow.amount,
            borrowDate: String(borrow.borrowDate || today).slice(0, 10),
            dueDate: String(borrow.dueDate || '9999-12-31').slice(0, 10),
            remark: borrow.remark || ''
          }
        : { id: null, ownerUserId: null, borrowerName: '', status: 'NORMAL', phone: '', email: '', amount: null, borrowDate: today, dueDate: '9999-12-31', remark: '' };
      this.showBorrow = true;
    },
    openDeposit(deposit) {
      const today = new Date().toISOString().slice(0, 10);
      this.depositForm = deposit
        ? {
            id: deposit.id,
            ownerUserId: deposit.ownerUserId,
            depositorName: deposit.depositorName,
            billType: deposit.billType || (Number(deposit.amount) < 0 ? 'WITHDRAW' : 'DEPOSIT'),
            amount: deposit.amount,
            bank: deposit.bank,
            depositDate: String(deposit.depositDate || today).slice(0, 10),
            dueDate: String(deposit.dueDate || '9999-12-31').slice(0, 10),
            status: deposit.status,
            remark: deposit.remark || ''
          }
        : { id: null, ownerUserId: null, depositorName: '', billType: 'DEPOSIT', amount: null, bank: '', depositDate: today, dueDate: '9999-12-31', status: 'NORMAL', remark: '' };
      this.showDeposit = true;
    },
    openUser(user) {
      this.userForm = user
        ? { userId: user.userId, username: user.username, password: '', email: user.email || '', role: user.role || 'USER' }
        : { userId: null, username: '', password: '', email: '', role: 'USER' };
      this.showUser = true;
    },
    async saveBorrow() {
      await this.run(async () => {
        const isEdit = !!this.borrowForm.id;
        const { ownerUserId, ...form } = this.borrowForm;
        const body = { ...form, dueDate: this.borrowForm.dueDate || null };
        const url = isEdit ? `/api/borrows/${this.borrowForm.id}` : '/api/borrows';
        const method = isEdit ? 'PUT' : 'POST';
        await api(url, { method, body: JSON.stringify(body) });
        if (isEdit && this.me.role === 'ADMIN' && this.borrowForm.ownerUserId) {
          await api(`/api/borrows/${this.borrowForm.id}/owner`, { method: 'PATCH', body: JSON.stringify({ ownerUserId: this.borrowForm.ownerUserId }) });
        }
        this.showBorrow = false; await this.loadBorrows();
      });
    },
    async saveDeposit() {
      await this.run(async () => {
        const isEdit = !!this.depositForm.id;
        const url = isEdit ? `/api/deposits/${this.depositForm.id}` : '/api/deposits';
        const method = isEdit ? 'PUT' : 'POST';
        const { ownerUserId, ...body } = this.depositForm;
        await api(url, { method, body: JSON.stringify(body) });
        if (isEdit && this.me.role === 'ADMIN' && this.depositForm.ownerUserId) {
          await api(`/api/deposits/${this.depositForm.id}/owner`, { method: 'PATCH', body: JSON.stringify({ ownerUserId: this.depositForm.ownerUserId }) });
        }
        this.showDeposit = false; await this.loadDeposits();
      });
    },
    openRepay(bill) {
      const today = new Date().toISOString().slice(0, 10);
      this.activeBill = bill;
      this.repayForm = { amount: null, repaymentDate: today, remark: '' };
      this.showRepay = true;
    },
    async saveRepay() {
      await this.run(async () => {
        await api(`/api/borrows/${this.activeBill.id}/repayments`, { method: 'POST', body: JSON.stringify(this.repayForm) });
        this.showRepay = false;
        await this.loadBorrows();
      });
    },
    openWithdraw() {
      const today = new Date().toISOString().slice(0, 10);
      this.activeBill = null;
      this.withdrawForm = { depositorName: '', amount: null, withdrawalDate: today, remark: '' };
      this.showWithdraw = true;
    },
    async saveWithdraw() {
      await this.run(async () => {
        await api('/api/deposits/withdrawals', { method: 'POST', body: JSON.stringify(this.withdrawForm) });
        this.showWithdraw = false;
        await this.loadDeposits();
        this.openMessage('操作成功', '取钱已保存，并新增一条负数存账单记录');
      });
    },
    async saveUser() {
      await this.run(async () => {
        if (this.userForm.userId) {
          await api(`/api/users/${this.userForm.userId}`, { method: 'PUT', body: JSON.stringify(this.userForm) });
          if (this.userForm.userId === this.me.userId) {
            this.me.username = this.userForm.username;
            this.me.role = this.userForm.role;
            localStorage.setItem('me', JSON.stringify(this.me));
          }
        } else {
          await api('/api/users', { method: 'POST', body: JSON.stringify(this.userForm) });
        }
        this.showUser = false;
        this.userForm = { userId: null, username: '', password: '', email: '', role: 'USER' };
        await this.loadUsers();
      });
    },
    async createLink() {
      await this.run(async () => {
        const data = await api('/api/borrows/links', { method: 'POST', body: '{}' });
        this.openMessage('匿名填写链接', data.url, data.url);
      });
    },
    async createWithdrawalLink() {
      await this.run(async () => {
        const data = await api('/api/deposits/withdrawal-links', { method: 'POST', body: '{}' });
        this.openMessage('匿名取钱链接', data.url, data.url);
      });
    },
    openMessage(title, text, copyText = '') {
      this.messageTitle = title;
      this.messageText = text;
      this.messageCopyText = copyText;
      this.showMessage = true;
    },
    async copyMessage() {
      if (!this.messageCopyText) return;
      try {
        await navigator.clipboard.writeText(this.messageCopyText);
        this.messageTitle = '已复制';
      } catch (e) {
        this.messageTitle = '复制失败';
      }
    },
    async approveBorrow(id) { await this.run(async () => { await api(`/api/borrows/${id}/approve`, { method: 'PATCH', body: '{}' }); await this.loadBorrows(); }); },
    async setBorrowStatus(b, status) { await this.run(async () => { await api(`/api/borrows/${b.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); await this.loadBorrows(); }); },
    async deleteBorrow(id) {
      if (!confirm('确认删除这条借账单吗？')) return;
      await this.run(async () => { await api(`/api/borrows/${id}`, { method: 'DELETE' }); await this.loadBorrows(); });
    },
    async sendOverdueReminder(email) { await this.run(async () => { await api('/api/borrows/overdue/remind', { method: 'POST', body: JSON.stringify({ email }) }); await this.loadOverdue(); }); },
    async approveWithdrawal(id) { await this.run(async () => { await api(`/api/deposits/${id}/approve-withdrawal`, { method: 'PATCH', body: '{}' }); await this.loadDeposits(); }); },
    async setDepositStatus(d, status) { await this.run(async () => { await api(`/api/deposits/${d.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); await this.loadDeposits(); }); },
    async deleteDeposit(id) {
      if (!confirm('确认删除这条存账单吗？')) return;
      await this.run(async () => { await api(`/api/deposits/${id}`, { method: 'DELETE' }); await this.loadDeposits(); });
    },
    async removeBlacklist(id) { await this.run(async () => { await api(`/api/security/blacklist/${id}`, { method: 'DELETE' }); await this.loadBlacklist(); }); },
    async loadReport() {
      await this.run(async () => {
        this.report = await api(`/api/reports?${queryString(this.reportQuery)}`);
      });
    },
    async changeReportType() {
      this.reportQuery.page = 1;
      this.report = { total: 0, groups: { items: [], total: 0, page: 1, size: this.reportQuery.size } };
      await this.loadReport();
    },
    async changeReportSize() {
      this.reportQuery.page = 1;
      await this.loadReport();
    },
    async changeReportPage(delta) {
      const next = this.reportQuery.page + delta;
      if (next < 1 || next > this.pageCount(this.report.groups?.total, this.reportQuery.size)) return;
      this.reportQuery.page = next;
      await this.loadReport();
    },
    async openReportDetail(group) {
      this.detailType = this.reportQuery.type;
      this.detailPage = 1;
      const items = group.items || [];
      const firstItem = items[0] || {};
      const paidTotal = items.reduce((total, item) => total + Number(item.paidAmount || 0), 0);
      this.detailParent = null;
      this.detail = {
        isReportDetail: true,
        bill: {
          ownerUserId: firstItem.ownerUserId || this.me.userId,
          borrowerName: this.reportQuery.type === 'BORROW' ? group.name : '',
          depositorName: this.reportQuery.type === 'DEPOSIT' ? group.name : '',
          amount: this.reportQuery.type === 'BORROW' ? paidTotal : group.total,
          remainingAmount: group.total,
          remark: `${group.name || '-'} 共 ${group.count} 笔`
        },
        records: { items, total: items.length, size: items.length || 1 }
      };
      this.showDetail = true;
    },
    async openReportBorrowRepayments(bill) {
      this.detailParent = {
        detailType: this.detailType,
        detailPage: this.detailPage,
        activeBill: this.activeBill,
        detail: this.detail
      };
      this.detailType = 'BORROW';
      this.activeBill = bill;
      this.detailPage = 1;
      await this.loadDetail();
    },
    async openBorrowDetail(bill) {
      this.detailParent = null;
      this.detailType = 'BORROW';
      this.activeBill = bill;
      this.detailPage = 1;
      await this.loadDetail();
      this.showDetail = true;
    },
    async openDepositDetail(bill) {
      this.detailParent = null;
      this.detailType = 'DEPOSIT';
      this.activeBill = bill;
      this.detailPage = 1;
      await this.loadDetail();
      this.showDetail = true;
    },
    async loadDetail() {
      const base = this.detailType === 'BORROW' ? 'borrows' : 'deposits';
      this.detail = await api(`/api/${base}/${this.activeBill.id}?page=${this.detailPage}&size=10`);
    },
    async deleteRepayment(record) {
      if (this.detailType !== 'BORROW') return;
      if (!confirm('确认删除这条还款记录吗？')) return;
      await this.run(async () => {
        await api(`/api/borrows/${this.activeBill.id}/repayments/${record.id}`, { method: 'DELETE' });
        await this.loadDetail();
        await this.loadBorrows();
      });
    },
    async sendAuditMailFromDetail() {
      if (!this.detail.bill?.id) return;
      await this.run(async () => {
        this.detail.bill = await api(`/api/borrows/${this.detail.bill.id}/audit-mail`, { method: 'POST', body: '{}' });
        await this.loadBorrows();
      });
    },
    async changeDetailPage(delta) {
      const pageData = this.detailPageData;
      const next = this.detailPage + delta;
      if (next < 1 || next > this.pageCount(pageData.total, pageData.size)) return;
      this.detailPage = next;
      await this.loadDetail();
    },
    closeDetail() {
      if (this.detailParent) {
        this.detailType = this.detailParent.detailType;
        this.detailPage = this.detailParent.detailPage;
        this.activeBill = this.detailParent.activeBill;
        this.detail = this.detailParent.detail;
        this.detailParent = null;
        return;
      }
      this.showDetail = false;
    },
    async exportReport() {
      await this.run(async () => {
        const res = await fetch(`/api/reports/export?${queryString(this.reportQuery)}`, { headers: { Authorization: `Bearer ${this.token}` } });
        if (!res.ok) throw new Error('导出失败');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = this.reportQuery.type === 'DEPOSIT' ? 'deposit-report.csv' : 'borrow-report.csv';
        a.click();
        URL.revokeObjectURL(url);
      });
    },
    money(v) { return Number(v || 0).toLocaleString('zh-CN', { style: 'currency', currency: 'CNY' }); },
    resetListState() {
      this.view = 'borrow';
      this.borrows = []; this.overdueGroups = []; this.deposits = []; this.users = []; this.blacklists = [];
      this.borrowQuery = { borrowerName: '', phone: '', email: '', borrowStartDate: '', borrowEndDate: '', dueStartDate: '', dueEndDate: '', page: 1, size: DEFAULT_PAGE_SIZE };
      this.depositQuery = { depositorName: '', bank: '', depositStartDate: '', depositEndDate: '', dueStartDate: '', dueEndDate: '', page: 1, size: DEFAULT_PAGE_SIZE };
      this.reportQuery = { type: 'BORROW', startDate: '', endDate: '9999-12-31', name: '', page: 1, size: DEFAULT_PAGE_SIZE };
      this.borrowPage = { page: 1, size: DEFAULT_PAGE_SIZE, total: 0 };
      this.depositPage = { page: 1, size: DEFAULT_PAGE_SIZE, total: 0 };
      this.report = { total: 0, groups: { items: [], total: 0, page: 1, size: DEFAULT_PAGE_SIZE } };
    },
    usernameById(id) {
      if (!id) return '-';
      if (Number(id) === Number(this.me.userId)) return this.me.username || '-';
      return (this.users.find((user) => Number(user.userId) === Number(id)) || {}).username || `用户 ${id}`;
    },
    pageCount(total, size) { return Math.max(Math.ceil(Number(total || 0) / Number(size || 10)), 1); },
    formatDate(v) { return formatDateValue(v); },
    formatDateTime(v) { return formatDateTimeValue(v); },
    statusText(s) { return s === 'VOID' ? '作废' : '正常'; },
    roleText(role) { return role === 'ADMIN' ? '管理员' : '普通用户'; },
    depositBillTypeText(type, amount) { return type === 'WITHDRAW' || Number(amount) < 0 ? '取钱' : '存钱'; },
    auditText(s) { return ({ APPROVED: '已通过', PENDING: '待审核', REJECTED: '已拒绝' })[s] || s; },
    mailStatusText(s) { return ({ NOT_SENT: '未发送', SENT: '已发送', FAILED: '发送失败' })[s] || '未发送'; }
  }
}).mount('#app');

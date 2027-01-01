import Alpine from "alpinejs";
import { getKitchen } from "./core-client.js";
import { HINH, MAC_DINH, KHOI_DAU } from "./hinh.js";
import { lookupPrologRule } from "./prolog-rules.js";

function renderSvgPaths(id) {
  const paths = HINH[id] || [];
  return paths
    .map(
      (h) =>
        `<path d="${h.d}" fill="${h.f}" stroke="${h.s}" stroke-width="${h.w}" stroke-linecap="round" stroke-linejoin="round"></path>`,
    )
    .join("");
}

function formatClause(g) {
  return `${g[0]}(${g.slice(1).join(", ")})`;
}

function formatDays(d) {
  if (d < 0) return "đã hỏng";
  if (d === 0) return "hết hạn hôm nay";
  return `còn ${d} ngày`;
}

function formatShortDays(d) {
  if (d < 0) return "hỏng";
  if (d === 0) return "hôm nay";
  return `${d} ngày`;
}

function cloneTu(tu) {
  return Object.fromEntries(Object.entries(tu).map(([k, v]) => [k, [...v]]));
}

Alpine.data("tuLanh", () => ({
  sanSang: false,
  loiTai: "",
  nguoi: KHOI_DAU.nguoi,
  tranh: [...KHOI_DAU.tranh],
  chon: KHOI_DAU.chon,
  xem: null,
  cua: false,
  roi: null,
  tu: cloneTu(KHOI_DAU.tu),

  // Dữ liệu danh mục và kết quả suy luận hoàn toàn lấy từ lõi Prolog qua core-client.
  danhMuc: { items: [], groups: [], dishes: [] },
  tenNL: {},
  donVi: {},
  tenNhom: {},
  tenMon: {},
  ketQua: { dishes: [], spoiled: [] },
  chungMinh: null,
  moLuat: null,

  // Trạng thái kéo thả bằng chuột và chạm (Pointer Events).
  keo: null,
  _choKeo: null,
  _henCham: null,
  _vuaKeo: false,
  _dangHoi: null,
  _canHoiLai: false,
  _kitchen: null,

  async init() {
    this._ganSuKienKeo();
    try {
      const kitchen = await getKitchen();
      this._kitchen = kitchen;
      const cat = kitchen.catalog();
      this.danhMuc = cat;
      this.tenNL = Object.fromEntries(cat.items.map((x) => [x.id, x.name]));
      this.donVi = Object.fromEntries(cat.items.map((x) => [x.id, x.unit]));
      this.tenNhom = Object.fromEntries(cat.groups.map((x) => [x.id, x.name]));
      this.tenMon = Object.fromEntries(cat.dishes.map((x) => [x.id, x.name]));
      await this.hoiLoi();
      this.sanSang = true;
    } catch (err) {
      this.loiTai = "Không khởi động được bộ suy luận Prolog.";
      console.error(err);
    }
  },

  taoCauHoi() {
    const items = this.danhMuc.items
      .filter((d) => this.tu[d.id])
      .map((d) => ({
        id: d.id,
        amount: this.tu[d.id][0],
        daysLeft: this.tu[d.id][1],
      }));
    return {
      items,
      people: this.nguoi,
      avoids: [...this.tranh],
    };
  },

  // Lõi chạy ngay trên luồng giao diện, nên mỗi lúc chỉ hỏi một câu. Bấm dồn dập thì bỏ qua các trạng thái
  // ở giữa và chỉ tính trạng thái cuối, thay vì xếp hàng tính đủ từng cú bấm.
  hoiLoi() {
    if (!this._kitchen) return Promise.resolve();
    this._canHoiLai = true;
    if (!this._dangHoi) {
      this._dangHoi = this._hoiToiKhiMoi().finally(() => {
        this._dangHoi = null;
      });
    }
    return this._dangHoi;
  },

  async _hoiToiKhiMoi() {
    while (this._canHoiLai) {
      // Nhường một nhịp để màn hình vẽ cú bấm vừa rồi và gom các cú bấm đến cùng lúc.
      await new Promise((xong) => setTimeout(xong));
      this._canHoiLai = false;
      const q = this.taoCauHoi();
      const mon = this.xem;
      const res = await this._kitchen.suggest(q);
      if (this._canHoiLai) continue;
      if (res.ok) this.ketQua = { dishes: res.dishes, spoiled: res.spoiled };
      if (!mon) continue;
      const ex = await this._kitchen.explain(q, mon);
      // Người dùng có thể đã bấm "Quay lại" trong lúc chờ.
      if (ex.ok && !this._canHoiLai && this.xem === mon) this.chungMinh = ex.proof;
    }
  },

  // === Tương tác cơ bản ===

  botNguoi() {
    if (this.nguoi <= 1) return;
    this.nguoi -= 1;
    this.hoiLoi();
  },

  themNguoi() {
    if (this.nguoi >= 12) return;
    this.nguoi += 1;
    this.hoiLoi();
  },

  bamTrongTu(id) {
    if (this._vuaKeo) return;
    if (!this.tu[id]) {
      this.chon = null;
      return;
    }
    this.chon = id;
    this.roi = null;
  },

  boVaoTu(id) {
    if (this.tu[id]) return;
    const def = MAC_DINH[id] || [1, 3, 1];
    this.tu = { ...this.tu, [id]: [def[0], def[1]] };
    this.chon = id;
    this.roi = id;
    this.hoiLoi();
  },

  bamNgoaiTu(id) {
    if (this._vuaKeo) return;
    this.boVaoTu(id);
  },

  layKhoiTu(id) {
    if (!this.tu[id]) return;
    const next = { ...this.tu };
    delete next[id];
    this.tu = next;
    if (this.chon === id) this.chon = null;
    if (this.roi === id) this.roi = null;
    this.hoiLoi();
  },

  suaDangChon(viTri, giaTriMoi) {
    const id = this.chon;
    if (!id || !this.tu[id]) return;
    const cap = [...this.tu[id]];
    cap[viTri] = giaTriMoi;
    this.tu = { ...this.tu, [id]: cap };
    this.hoiLoi();
  },

  itHon() {
    const id = this.chon;
    if (!id || !this.tu[id]) return;
    const buoc = (MAC_DINH[id] && MAC_DINH[id][2]) || 1;
    this.suaDangChon(0, Math.max(buoc, this.tu[id][0] - buoc));
  },

  nhieuHon() {
    const id = this.chon;
    if (!id || !this.tu[id]) return;
    const buoc = (MAC_DINH[id] && MAC_DINH[id][2]) || 1;
    this.suaDangChon(0, Math.min(100000, this.tu[id][0] + buoc));
  },

  somHon() {
    const id = this.chon;
    if (!id || !this.tu[id]) return;
    this.suaDangChon(1, Math.max(-365, this.tu[id][1] - 1));
  },

  muonHon() {
    const id = this.chon;
    if (!id || !this.tu[id]) return;
    this.suaDangChon(1, Math.min(3650, this.tu[id][1] + 1));
  },

  doiTranh(nhomId) {
    if (this.tranh.includes(nhomId)) {
      this.tranh = this.tranh.filter((x) => x !== nhomId);
    } else {
      this.tranh = [...this.tranh, nhomId];
    }
    this.hoiLoi();
  },

  async moViSao(monId) {
    this.xem = monId;
    this.cua = true;
    this.moLuat = null;
    await this.hoiLoi();
  },

  quayLai() {
    this.xem = null;
    this.chungMinh = null;
    this.moLuat = null;
  },

  dongMoCua() {
    this.cua = !this.cua;
    this.xem = null;
    this.chungMinh = null;
    this.moLuat = null;
  },

  doiLuat(key) {
    this.moLuat = this.moLuat === key ? null : key;
  },

  // === Kéo thả bằng chuột và bằng tay (Pointer Events) ===

  batDauKeo(event, id, nguon) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (nguon === "inside" && !this.tu[id]) return;
    if (nguon === "outside" && this.tu[id]) return;

    this._huyChoKeo();
    const state = {
      id,
      nguon,
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      active: false,
      daDiChuyen: false,
    };
    this._choKeo = state;

    // Trên cảm ứng chờ giữ ngắn để phân biệt vuốt cuộn trang với kéo đồ.
    if (event.pointerType === "touch") {
      this._henCham = setTimeout(() => {
        // Alpine bọc _choKeo trong proxy, so thẳng với state sẽ luôn khác nhau.
        if (Alpine.raw(this._choKeo) === state && !state.active) {
          this._kichHoatKeo(state);
        }
      }, 170);
    }
  },

  _kichHoatKeo(state) {
    state.active = true;
    this.keo = {
      id: state.id,
      nguon: state.nguon,
      ten: this.tenNL[state.id] || state.id,
      x: state.x,
      y: state.y,
      dungVung: this._kiemVungTha(state.nguon, state.x, state.y),
    };
  },

  _kiemVungTha(nguon, x, y) {
    const tuEl = document.querySelector('[data-drop-zone="inside"]');
    const ngoaiEl = document.querySelector('[data-drop-zone="outside"]');
    const trongRect = (el, pad = 12) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    };
    if (nguon === "outside") {
      return trongRect(tuEl, 16);
    }
    // Kéo từ trong tủ: thả vào khu đồ để ngoài hoặc ra ngoài hẳn thân tủ đều tính là lấy ra.
    // Trên màn hình hẹp, khu để ngoài nằm khuất bên dưới nên thanh nút ở đáy làm chỗ thả.
    return trongRect(ngoaiEl, 24) || trongRect(document.querySelector(".chuyen"), 8) || !trongRect(tuEl, -6);
  },

  _huyChoKeo() {
    if (this._henCham) {
      clearTimeout(this._henCham);
      this._henCham = null;
    }
    this._choKeo = null;
  },

  _ganSuKienKeo() {
    const onMove = (e) => {
      const st = this._choKeo;
      if (!st || e.pointerId !== st.pointerId) return;
      st.x = e.clientX;
      st.y = e.clientY;
      const dist = Math.hypot(st.x - st.startX, st.y - st.startY);
      if (dist > 8) st.daDiChuyen = true;
      if (!st.active) {
        if (st.pointerType === "touch") {
          // Nếu ngón tay di chuyển trước khi giữ đủ 170ms thì nhường cho cuộn trang.
          if (dist > 12) this._huyChoKeo();
          return;
        }
        if (dist > 8) {
          this._kichHoatKeo(st);
        }
        return;
      }
      this.keo = {
        ...this.keo,
        x: st.x,
        y: st.y,
        dungVung: this._kiemVungTha(st.nguon, st.x, st.y),
      };
    };

    const onTouchMove = (e) => {
      if (this._choKeo && this._choKeo.active) {
        e.preventDefault();
      }
    };

    const onUp = (e) => {
      const st = this._choKeo;
      if (!st || e.pointerId !== st.pointerId) return;
      // Giữ hơi lâu rồi nhả tại chỗ vẫn là một cú bấm.
      const wasActive = st.active && st.daDiChuyen;
      const id = st.id;
      const nguon = st.nguon;
      const dungVung = wasActive && this._kiemVungTha(nguon, e.clientX, e.clientY);
      this._huyChoKeo();
      this.keo = null;

      if (wasActive) {
        this._vuaKeo = true;
        setTimeout(() => {
          this._vuaKeo = false;
        }, 60);
        if (dungVung) {
          if (nguon === "outside") this.boVaoTu(id);
          else this.layKhoiTu(id);
        }
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    // Hệ điều hành ngắt giữa chừng (cuộc gọi, thông báo) thì đồ ở yên chỗ cũ.
    window.addEventListener("pointercancel", (e) => {
      if (!this._choKeo || e.pointerId !== this._choKeo.pointerId) return;
      this._huyChoKeo();
      this.keo = null;
    });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
  },

  // === Dữ liệu hiển thị (chỉ định dạng lại đầu ra từ lõi Prolog) ===

  svgPaths(id) {
    return renderSvgPaths(id);
  },

  luongChu(id, amt) {
    return `${amt} ${this.donVi[id] || ""}`.trim();
  },

  tenThuong(id) {
    return (this.tenNL[id] || id).toLowerCase();
  },

  get lienQuan() {
    const set = new Set();
    const pf = this.chungMinh;
    if (!pf) return set;
    for (const k of pf[1]) {
      for (const x of [k, ...k[1]]) {
        for (const a of x[0].slice(1)) {
          if (typeof a === "string") set.add(a);
        }
      }
    }
    return set;
  },

  get trongTu() {
    const pf = this.chungMinh;
    const lien = this.lienQuan;
    const c = this.chon && this.tu[this.chon] ? this.chon : null;
    return this.danhMuc.items.map((item) => {
      const n = item.id;
      const v = this.tu[n];
      const dangThaVao = this.keo && this.keo.nguon === "outside" && this.keo.id === n;
      if (!v) {
        return {
          id: n,
          co: false,
          ten: "",
          phu: "",
          dangChon: false,
          hong: false,
          gap: false,
          mo: false,
          roi: false,
          dangKeo: false,
          dichTha: !!dangThaVao,
          noi: `Chỗ trống của ${item.name}`,
        };
      }
      const hong = v[1] < 0;
      const gap = !hong && v[1] <= 2;
      return {
        id: n,
        co: true,
        ten: item.name,
        phu: `${this.luongChu(n, v[0])}, ${formatShortDays(v[1])}`,
        dangChon: c === n,
        hong,
        gap,
        mo: !!pf && !lien.has(n),
        roi: this.roi === n,
        dangKeo: !!(this.keo && this.keo.nguon === "inside" && this.keo.id === n),
        dichTha: false,
        noi: `${item.name}, ${this.luongChu(n, v[0])}, ${formatDays(v[1])}`,
      };
    });
  },

  get dangChonObj() {
    const c = this.chon && this.tu[this.chon] ? this.chon : null;
    if (!c) return null;
    const [amt, days] = this.tu[c];
    return {
      id: c,
      ten: this.tenNL[c] || c,
      luong: this.luongChu(c, amt),
      ngay: formatDays(days).replace("hết hạn ", ""),
    };
  },

  get dsTranh() {
    return this.danhMuc.groups.map((g) => ({
      id: g.id,
      ten: g.name,
      co: this.tranh.includes(g.id),
    }));
  },

  get nau() {
    const tilts = ["-1.6deg", "1.2deg", ".8deg", "-1deg"];
    return this.ketQua.dishes
      .filter((d) => d.status === "COOKABLE")
      .map((d, i) => {
        const r = d.rescues[0];
        const th = d.uses
          .filter((u) => u.insteadOf)
          .map((u) => `${this.tenThuong(u.item)} thay ${this.tenThuong(u.insteadOf)}`)
          .join(", ");
        const loi =
          (r ? `Cứu ${this.tenThuong(r.item)}, ${formatDays(r.daysLeft)}.` : "Đồ còn tươi, chưa gấp.") +
          (th ? ` Lấy ${th}.` : "");
        return {
          id: d.id,
          ten: this.tenMon[d.id] || d.id,
          nghieng: tilts[i % tilts.length],
          loi,
        };
      });
  },

  get thieu() {
    return this.ketQua.dishes
      .filter((d) => d.status === "MISSING")
      .map((d) => ({
        id: d.id,
        ten: this.tenMon[d.id] || d.id,
        loi: d.missing.map((m) => `${this.luongChu(m.item, m.amount)} ${this.tenThuong(m.item)}`).join(", "),
      }));
  },

  get loai() {
    return this.ketQua.dishes
      .filter((d) => d.status === "EXCLUDED")
      .map((d) => ({
        id: d.id,
        ten: this.tenMon[d.id] || d.id,
      }));
  },

  get ngoai() {
    return this.danhMuc.items
      .filter((d) => !this.tu[d.id])
      .map((d) => ({
        id: d.id,
        ten: d.name,
        dangKeo: !!(this.keo && this.keo.nguon === "outside" && this.keo.id === d.id),
      }));
  },

  get loiNgoai() {
    if (this.keo && this.keo.nguon === "inside") {
      return "Thả vào đây để lấy ra khỏi tủ.";
    }
    return this.ngoai.length === 0
      ? "Mọi thứ đã ở trong tủ."
      : "Còn để ngoài. Bấm hoặc kéo để bỏ vào tủ.";
  },

  get chuCua() {
    if (this.keo && this.keo.nguon === "inside") return "Thả vào đây để lấy ra";
    return this.cua ? "Mở cửa, xem trong tủ" : `Đóng cửa, xem ${this.nau.length} món nấu được`;
  },

  get vs() {
    const pf = this.chungMinh;
    if (!pf || !this.xem) return null;

    const noi = {
      can: (n, a) => `Cần ${this.luongChu(n, a)}`,
      con_tot: (n, a, d) => `Trong tủ có ${this.luongChu(n, a)}, ${formatDays(d)}`,
      khong_tranh: () => "Bạn không tránh thứ này",
      tranh: (_n, g) => `Bạn tránh ${this.tenNhom[g] || g}`,
      da_hong: (n, d) => `${this.tenNL[n] || n} đã hỏng ${-d} ngày`,
      khong_du: (n, c, a) =>
        a
          ? `Cần ${this.luongChu(n, c)}, trong tủ chỉ có ${this.luongChu(n, a)}`
          : `Cần ${this.luongChu(n, c)}, trong tủ không có`,
      luat_thay: (_m, a, b) => `Với món này, luật cho thay ${this.tenThuong(a)} bằng ${this.tenThuong(b)}`,
      khong_co_luat_thay: (_m, n) => `Không có luật nào cho thay ${this.tenThuong(n)} ở món này`,
    };

    const cau = {
      du: (n) => `Đủ ${this.tenThuong(n)}`,
      thay: (a, b) => `Dùng ${this.tenThuong(b)} thay ${this.tenThuong(a)}`,
      thieu: (n, a) => `Thiếu ${this.luongChu(n, a)} ${this.tenThuong(n)}`,
      chan: (n) => `Món này phải có ${this.tenThuong(n)}`,
    };

    const tieuDe = {
      nau_duoc: "Nấu được ",
      con_thieu: "Chưa nấu được ",
      loai: "Loại ",
    };

    const rootGoal = pf[0];
    const monId = this.xem;

    return {
      nen: rootGoal[0] === "nau_duoc" ? "#ffd94a" : "#fffef8",
      dau: `${tieuDe[rootGoal[0]]}${(this.tenMon[monId] || monId).toLowerCase()}, vì`,
      ma: formatClause(rootGoal),
      key: "root",
      luat: lookupPrologRule(rootGoal, monId),
      buoc: pf[1].map((k, i) => {
        const g = k[0];
        const xau = g[0] === "thieu" || g[0] === "chan";
        const childGoals = k[1].map((x) => x[0]);
        return {
          key: `step-${i}`,
          cau: cau[g[0]](...g.slice(1)),
          ma: formatClause(g),
          luat: lookupPrologRule(g, monId, childGoals),
          mau: xau ? "#bb2c46" : "#17323b",
          dau: xau ? "M8.5 8.5l9 9M17.5 8.5l-9 9" : "M7.5 13.5l4 4 7.5-8.5",
          duoi: i === pf[1].length - 1 ? "8px" : "-2px",
          con: k[1]
            .filter((x) => x[0][0] !== "khong_tranh" || this.tranh.length > 0)
            .map((x, j) => ({
              key: `sub-${i}-${j}`,
              cau: noi[x[0][0]](...x[0].slice(1)),
              ma: formatClause(x[0]),
              luat: lookupPrologRule(x[0], monId),
            })),
        };
      }),
    };
  },
}));

Alpine.start();

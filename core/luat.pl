% Luật suy luận của Tủ Lạnh Biết Luật.
% Mọi quyết định về chọn nguyên liệu, thay thế, loại món, xếp thứ tự và cây "vì sao?" đều nằm ở đây.

:- use_module(library(lists)).
:- dynamic(trong_tu/3).
:- dynamic(tranh/1).

% === 1. Danh mục từ cơ sở tri thức ===

% Lấy toàn bộ danh mục nguyên liệu, nhóm và món theo đúng thứ tự trong du-lieu.pl.
danh_muc(DsNL, DsNhom, DsMon) :-
    findall(nl(Id, Ten, Dv), nguyen_lieu(Id, Ten, Dv), DsNL),
    findall(nh(Id, Ten), ten_nhom(Id, Ten), DsNhom),
    findall(m(Id, Ten), mon(Id, Ten), DsMon).

% === 2. Kiểm tra trạng thái nguyên liệu trong tủ ===

% Nguyên liệu bị tránh nếu nó thuộc một nhóm nằm trong danh sách tranh/1.
bi_tranh(N, Nhom) :-
    nhom(N, Nhom),
    tranh(Nhom), !.

% Khẳng định nguyên liệu không nằm trong bất kỳ nhóm nào bị người dùng tránh.
khong_tranh(N) :-
    \+ bi_tranh(N, _).

% Nguyên liệu còn dùng được khi có trong tủ và số ngày còn lại từ 0 trở lên (hết hạn hôm nay vẫn dùng).
con_tot(N, Co, Ngay) :-
    trong_tu(N, Co, Ngay),
    Ngay >= 0, !.

% Nguyên liệu đã hỏng khi số ngày còn lại nhỏ hơn 0.
da_hong(N, Ngay) :-
    trong_tu(N, _, Ngay),
    Ngay < 0, !.

% Trả về lượng còn tốt trong tủ; nếu không có hoặc đã hỏng thì lượng dùng được là 0.
luong_tot(N, Co) :-
    con_tot(N, Co, _), !.
luong_tot(_, 0).

% Chọn lý do một nguyên liệu chưa đáp ứng đủ: ưu tiên báo đã hỏng trước khi báo không đủ lượng.
ly_do_khong_du(N, _Can, proof(da_hong(N, Ngay), [])) :-
    da_hong(N, Ngay), !.
ly_do_khong_du(N, Can, proof(khong_du(N, Can, Co), [])) :-
    luong_tot(N, Co).

% Chọn lý do gốc khiến nguyên liệu không dùng trực tiếp được: bị tránh, đã hỏng hoặc không đủ.
ly_do_goc(N, _Can, proof(tranh(N, Nhom), [])) :-
    bi_tranh(N, Nhom), !.
ly_do_goc(N, Can, LyDo) :-
    ly_do_khong_du(N, Can, LyDo).

% === 3. Năm nhánh suy luận cho từng nguyên liệu của món ===

% Nhánh 1: nguyên liệu gốc không bị tránh, còn tốt và đủ lượng cho số người.
xet_nguyen_lieu(_Mon, N, LuongMotNguoi, SoNguoi,
                du(use(N, Can, none),
                   proof(du(N), [
                       proof(can(N, Can), []),
                       proof(con_tot(N, Co, Ngay), []),
                       proof(khong_tranh(N), [])
                   ]))) :-
    Can is LuongMotNguoi * SoNguoi,
    khong_tranh(N),
    con_tot(N, Co, Ngay),
    Co >= Can, !.

% Nhánh 2: thử quay lui qua các luat_thay/4 của món để tìm nguyên liệu thay không bị tránh và đủ lượng.
xet_nguyen_lieu(Mon, N, LuongMotNguoi, SoNguoi,
                thay(use(S, CanS, N),
                     proof(thay(N, S), [
                         LyDo,
                         proof(luat_thay(Mon, N, S), []),
                         proof(can(S, CanS), []),
                         proof(con_tot(S, CoS, NgayS), []),
                         proof(khong_tranh(S), [])
                     ]))) :-
    Can is LuongMotNguoi * SoNguoi,
    luat_thay(Mon, N, S, LuongThay),
    khong_tranh(S),
    CanS is LuongThay * SoNguoi,
    con_tot(S, CoS, NgayS),
    CoS >= CanS, !,
    ly_do_goc(N, Can, LyDo).

% Nhánh 3: nguyên liệu gốc bị tránh nhưng có luật thay bằng nguyên liệu không bị tránh dù hiện chưa đủ.
xet_nguyen_lieu(Mon, N, _LuongMotNguoi, SoNguoi,
                thieu(miss(S, ConThieu, N),
                      proof(thieu(S, ConThieu), [
                          proof(tranh(N, Nhom), []),
                          proof(luat_thay(Mon, N, S), []),
                          LyDoS
                      ]))) :-
    bi_tranh(N, Nhom),
    luat_thay(Mon, N, S, LuongThay),
    khong_tranh(S), !,
    CanS is LuongThay * SoNguoi,
    luong_tot(S, CoS),
    ConThieu is CanS - CoS,
    ly_do_khong_du(S, CanS, LyDoS).

% Nhánh 4: nguyên liệu gốc bị tránh và không có luật thay hợp lệ nào nên chặn hẳn món ăn.
xet_nguyen_lieu(Mon, N, _LuongMotNguoi, _SoNguoi,
                chan(block(N, Nhom),
                     proof(chan(N), [
                         proof(tranh(N, Nhom), []),
                         proof(khong_co_luat_thay(Mon, N), [])
                     ]))) :-
    bi_tranh(N, Nhom), !.

% Nhánh 5: nguyên liệu gốc không bị tránh và chưa đủ lượng (cũng không thay được) nên đưa vào danh sách mua thêm.
xet_nguyen_lieu(_Mon, N, LuongMotNguoi, SoNguoi,
                thieu(miss(N, ConThieu, none),
                      proof(thieu(N, ConThieu), [LyDo]))) :-
    Can is LuongMotNguoi * SoNguoi,
    luong_tot(N, Co),
    ConThieu is Can - Co,
    ly_do_khong_du(N, Can, LyDo).

% Duyệt lần lượt mọi nguyên liệu can/3 của món và tách thành 4 danh sách: dùng, thiếu, chặn, chứng minh.
xet_ds_nguyen_lieu(_, _, [], [], [], [], [], []).
xet_ds_nguyen_lieu(Mon, SoNguoi, [can(N, Luong) | ConLai],
                   Uses, Missing, Blocked, [P | PCon], Bk) :-
    xet_nguyen_lieu(Mon, N, Luong, SoNguoi, KQ),
    phan_loai_kq(KQ, P, Uses, UsesCon, Missing, MissCon, Blocked, BlockCon, Bk, BkCon),
    xet_ds_nguyen_lieu(Mon, SoNguoi, ConLai, UsesCon, MissCon, BlockCon, PCon, BkCon).

% Ghép kết quả của một nguyên liệu vào đúng danh sách nhờ unification trực tiếp ở đầu luật.
phan_loai_kq(du(U, P), P, [U | UT], UT, M, M, B, B, Bk, Bk).
phan_loai_kq(thay(U, P), P, [U | UT], UT, M, M, B, B, Bk, Bk).
phan_loai_kq(thieu(Ms, P), P, U, U, [Ms | MT], MT, B, B, Bk, Bk).
phan_loai_kq(chan(Bl, P), P, U, U, M, M, [Bl | BT], BT, [P | BkT], BkT).

% === 4. Trạng thái món, cứu đồ sắp hết hạn và xếp thứ tự ===

% Sắp xếp tăng dần các cặp cap(Khoa, GiaTri) bằng insertion sort để giữ ổn định và không xóa trùng.
sap_xep_cap([], []).
sap_xep_cap([X | ConLai], DaXep) :-
    sap_xep_cap(ConLai, ConDaXep),
    chen_co_thu_tu(X, ConDaXep, DaXep).

% Chèn một cặp vào đúng vị trí theo thứ tự chuẩn của khóa Prolog (@=<).
chen_co_thu_tu(X, [], [X]).
chen_co_thu_tu(cap(K1, V1), [cap(K2, V2) | T], [cap(K1, V1), cap(K2, V2) | T]) :-
    K1 @=< K2, !.
chen_co_thu_tu(X, [H | T], [H | KQ]) :-
    chen_co_thu_tu(X, T, KQ).

% Gỡ bỏ phần khóa sau khi đã sắp xếp xong.
lay_gia_tri_cap([], []).
lay_gia_tri_cap([cap(_, V) | T], [V | KQ]) :-
    lay_gia_tri_cap(T, KQ).

% Tìm vị trí gốc của nguyên liệu trong danh sách nguyen_lieu/3 để phá hòa khi xếp rescues.
vi_tri_trong_ds(X, [X | _], 0) :- !.
vi_tri_trong_ds(X, [_ | T], Vt) :-
    vi_tri_trong_ds(X, T, Vt1),
    Vt is Vt1 + 1.

% Lọc các nguyên liệu sẽ dùng có hạn dùng <= 2 ngày để đưa vào rescues.
loc_cuu_do([], _, []).
loc_cuu_do([use(Id, _, _) | T], ThuTuNL, [cap(k_cuu(Ngay, Vt), cuu(Id, Ngay)) | KQ]) :-
    trong_tu(Id, _, Ngay),
    Ngay =< 2, !,
    vi_tri_trong_ds(Id, ThuTuNL, Vt),
    loc_cuu_do(T, ThuTuNL, KQ).
loc_cuu_do([_ | T], ThuTuNL, KQ) :-
    loc_cuu_do(T, ThuTuNL, KQ).

% Tìm số ngày còn lại nhỏ nhất trong các nguyên liệu sẽ dùng; không dùng món nào thì trả 1000000.
ngay_nho_nhat([], 1000000).
ngay_nho_nhat([use(Id, _, _) | T], Min) :-
    trong_tu(Id, _, Ngay),
    ngay_nho_nhat(T, MinCon),
    (Ngay < MinCon -> Min = Ngay ; Min = MinCon).

% Đếm số nguyên liệu được dùng bằng luật thay thế trong món.
dem_so_thay([], 0).
dem_so_thay([use(_, _, none) | T], Dem) :- !,
    dem_so_thay(T, Dem).
dem_so_thay([use(_, _, _) | T], Dem) :-
    dem_so_thay(T, Dem1),
    Dem is Dem1 + 1.

% Đánh giá một món ăn thành cả kết quả JSON (kèm khóa sắp xếp) lẫn cây chứng minh "vì sao?".
danh_gia_mon(Mon, ThuTuMon, SoNguoi, ThuTuNL,
             cap(Khoa, mon_kq(Mon, Status, Rescues, FinalUses, FinalMissing, Blocked)),
             Proof) :-
    findall(can(N, Luong), can(Mon, N, Luong), DsCan),
    xet_ds_nguyen_lieu(Mon, SoNguoi, DsCan, Uses, Missing, Blocked, Kids, Bk),
    tong_hop_mon(Mon, ThuTuMon, ThuTuNL, Uses, Missing, Blocked, Kids, Bk,
                 Khoa, Status, Rescues, FinalUses, FinalMissing, Proof).

% Món bị chặn thì loại hẳn: uses, missing, rescues để rỗng và chỉ giữ các chứng minh chan/1.
tong_hop_mon(Mon, ThuTuMon, _ThuTuNL, _Uses, _Missing, Blocked, _Kids, Bk,
             khoa(2, 0, 0, 0, 0, ThuTuMon), 'EXCLUDED', [], [], [],
             proof(loai(Mon), Bk)) :-
    Blocked \= [], !.

% Món không bị chặn nhưng còn thiếu nguyên liệu: xếp nhóm MISSING theo số thứ thiếu và độ gấp.
tong_hop_mon(Mon, ThuTuMon, ThuTuNL, Uses, Missing, [], Kids, _Bk,
             khoa(1, SoThieu, NgayMin, AmCuu, SoThay, ThuTuMon), 'MISSING', Rescues, Uses, Missing,
             proof(con_thieu(Mon), Kids)) :-
    Missing \= [], !,
    loc_cuu_do(Uses, ThuTuNL, CapCuu),
    sap_xep_cap(CapCuu, CapCuuXep),
    lay_gia_tri_cap(CapCuuXep, Rescues),
    length(Missing, SoThieu),
    ngay_nho_nhat(Uses, NgayMin),
    length(Rescues, SoCuu),
    AmCuu is -SoCuu,
    dem_so_thay(Uses, SoThay).

% Món không bị chặn và không thiếu nguyên liệu nào: nấu được ngay (COOKABLE), ưu tiên cứu đồ sắp hết hạn.
tong_hop_mon(Mon, ThuTuMon, ThuTuNL, Uses, [], [], Kids, _Bk,
             khoa(0, 0, NgayMin, AmCuu, SoThay, ThuTuMon), 'COOKABLE', Rescues, Uses, [],
             proof(nau_duoc(Mon), Kids)) :-
    loc_cuu_do(Uses, ThuTuNL, CapCuu),
    sap_xep_cap(CapCuu, CapCuuXep),
    lay_gia_tri_cap(CapCuuXep, Rescues),
    ngay_nho_nhat(Uses, NgayMin),
    length(Rescues, SoCuu),
    AmCuu is -SoCuu,
    dem_so_thay(Uses, SoThay).

% Đánh giá toàn bộ danh sách món kèm chỉ số gốc để phá hòa theo thứ tự khai báo trong du-lieu.pl.
danh_gia_tat_ca([], _, _, _, []).
danh_gia_tat_ca([Mon | ConLai], Stt, SoNguoi, ThuTuNL, [Cap | KQ]) :-
    danh_gia_mon(Mon, Stt, SoNguoi, ThuTuNL, Cap, _),
    SttTiep is Stt + 1,
    danh_gia_tat_ca(ConLai, SttTiep, SoNguoi, ThuTuNL, KQ).

% Liệt kê toàn bộ đồ đã hỏng trong tủ theo đúng thứ tự nguyen_lieu/3.
do_da_hong(DsHong) :-
    findall(Id, (nguyen_lieu(Id, _, _), da_hong(Id, _)), DsHong).

% Truy vấn chính cho suggest/1: trả danh sách món đã xếp hạng và danh sách đồ hỏng.
goi_y(SoNguoi, DsMonDaXep, DsHong) :-
    findall(Id, nguyen_lieu(Id, _, _), ThuTuNL),
    findall(M, mon(M, _), TatCaMon),
    danh_gia_tat_ca(TatCaMon, 0, SoNguoi, ThuTuNL, DsCap),
    sap_xep_cap(DsCap, DsCapXep),
    lay_gia_tri_cap(DsCapXep, DsMonDaXep),
    do_da_hong(DsHong).

% Truy vấn chính cho explain/2: trả cây chứng minh "vì sao?" của đúng một món ăn.
giai_thich(SoNguoi, Mon, Proof) :-
    findall(Id, nguyen_lieu(Id, _, _), ThuTuNL),
    danh_gia_mon(Mon, 0, SoNguoi, ThuTuNL, _, Proof).

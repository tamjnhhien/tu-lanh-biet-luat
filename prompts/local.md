# Prompt chạy trên máy (Copilot trong WSL): trọn trang Tủ Lạnh Biết Luật

Bạn làm một mình trong repo này, chạy lệnh và sửa file trực tiếp. Claude sẽ review PR.

## Bước 0: vào đúng repo
Repo: `tamjnhhien/tu-lanh-biet-luat`. Mọi thứ nằm trong `./project` (hoặc `./projects` nếu đã có) tính từ thư mục đang mở terminal.

1. `gh auth status --hostname github.com` phải là tài khoản `tamjnhhien`. Khác hoặc chưa đăng nhập thì DỪNG và báo tôi.
2. Chạy:
   ```bash
   export GH_PAGER=cat GIT_PAGER=cat PAGER=cat      # không thì gh và git mở trình xem và treo terminal
   [ -d web-ci ] || { d=project; [ -d projects ] && d=projects; mkdir -p "$d" && cd "$d"; }
   for r in web-ci web-template; do if [ -d $r ]; then git -C $r pull --ff-only; else git clone https://github.com/tamjnhhien/$r; fi; done
   bash web-ci/tools/new_repo.sh food tu-lanh-biet-luat
   cd tu-lanh-biet-luat
   ```
   `new_repo.sh` tạo repo, đặt email ẩn danh, bật Pages và chờ CI lần đầu. Repo có sẵn trên GitHub thì nó chỉ clone về, có sẵn trên máy thì nó giữ nguyên.
3. Thư mục có thay đổi chưa commit mà không phải của bạn thì DỪNG và hỏi tôi.
4. Dùng `gh pr create` để mở PR. Chờ CI bằng `gh run watch <id> --exit-status`, lấy id từ `gh api "repos/tamjnhhien/tu-lanh-biet-luat/actions/runs?branch=<nhánh>&per_page=1" --jq '.workflow_runs[0].id'`. Đọc lỗi bằng `gh run view <id> --log-failed`. Bản `gh` trên máy có thể cũ, cờ nào không có thì dùng `gh api`.

## Việc cần làm
Đọc `AGENTS.md`, `docs/brief.md`, `contract/`, `docs/design/`. Bạn lo trọn trang này: lõi trong `core/`, giao diện trong `web/`.

**Mục tiêu đợt này, không làm hơn:** 15 nguyên liệu, 8 món và câu trả lời “vì sao?”

**Mở trang ra là làm được ngay:** Bỏ đồ vào tủ.
**Tính năng chữ ký:** Bấm “vì sao?” để xem chuỗi luật dẫn tới món được gợi ý. Mẫu đã vẽ sẵn thì làm luôn; chưa có thì chừa chỗ.

### Lõi
- Ngôn ngữ: Prolog. Cách chạy: Luật Prolog chạy trong trình duyệt bằng Tau Prolog hoặc SWI-Prolog WASM.
- Kiến trúc: Logic programming: viết luật, máy tự tìm lời giải.
- Mô hình dữ liệu: ingredient, recipe, substitute, expires, avoids. Database (Cơ sở tri thức Prolog) chưa làm ở đợt này; giữ dữ liệu trong bộ nhớ.
- Có `contract/core.d.ts` thì làm đúng theo nó; thấy sai thì ghi vào PR, không tự sửa. Chưa có thì đề xuất bản ngắn nhất rồi DỪNG chờ tôi duyệt.

Luật nghiệp vụ, mỗi luật liên quan tới lát cắt này cần ít nhất một test đúng và một test cố tình vi phạm:
1. Ưu tiên món dùng đồ sắp hết hạn
2. Thay nguyên liệu chỉ khi luật cho phép
3. Món chứa thứ người dùng tránh thì loại hẳn, không chỉ xếp sau

### Giao diện
- Có `docs/design/mau.html` thì đó là chuẩn: mở trong trình duyệt, bấm hết, đọc `docs/design/README.md`. Dựng lại bằng Alpine.js, giữ mọi điều "Phải giữ", rồi làm tốt hơn ở phần "Được làm tốt hơn". Chưa có mẫu thì vẽ 2 phác thảo khác hẳn nhau, chụp ảnh, rồi DỪNG để tôi chọn.
- Ẩn dụ: Tủ lạnh mở cửa, giấy nhớ dán bên ngoài. Che hết chữ vẫn phải đoán ra.
- Bố cục: Mặt cắt tủ lạnh có kệ, món hiện thành giấy nhớ trên cửa.
- Điều hướng: Mở và đóng cửa tủ.
- Font: Mali, nạp đủ bộ chữ tiếng Việt.
- Màu nền, chữ, chính, nhấn: #e6f4f7 · #17323b · #f2b705 · #e0455e. Chỉ thêm sắc độ của chúng và các màu đã có trong mẫu. Chữ thường đạt tương phản 4,5:1.
- Chuyển động: Cửa tủ mở, đồ rơi nhẹ vào kệ. Tắt khi máy bật giảm chuyển động.
- Tham khảo: SuperCook (tìm món theo đồ đang có); Cookpad (công thức đời thường, chữ ngắn). Ghi vào `docs/ux-notes.md` hai điều học được và một điều họ làm dở. Không chép logo, ảnh, chữ hay bố cục nguyên mẫu.

**Cấm:** Không làm lưới ảnh món ăn có tim và sao

### Thứ tự
Làm trên nhánh `lat-cat-1` tạo từ `main`. Nếu đã có nhánh hoặc PR `core/lat-cat-1` hay `lat-cat-1` thì đọc và làm tiếp từ đó, không viết lại phần đã xong. **Xong mỗi bước thì commit và push ngay**, để mất phiên cũng không mất việc.

1. **Thử đường ống:** một hàm nhỏ nhất đi hết Prolog → `dist/core.js` → gọi được trong trình duyệt. Không thông sau 3 cách thử thì DỪNG, báo vướng ở đâu. Không lặng lẽ đổi sang ngôn ngữ khác.
2. **Test trước:** viết test luật nghiệp vụ, chạy và thấy đỏ.
3. **Lõi:** viết cho test xanh. Lõi không gọi giao diện, mạng hay đồng hồ hệ thống.
4. **Giao diện:** dựng theo mẫu, gọi lõi qua đúng một file `web/src/core-client`.
5. **Nối thật:** không còn dữ liệu giả nào thay cho lõi. `make setup`, `make check`, `make build` chạy được từ máy sạch; phiên bản ngôn ngữ khai trong `mise.toml`.
6. **Tự kiểm:** mở bản `dist/` ở 360px, 820px và 1360px, bấm hết thao tác, dùng thử bằng bàn phím, so với ảnh trong `docs/design/`, sửa lỗi console. Lưu ảnh vào `docs/shots/`.
7. **Mở PR** vào `main`. Mô tả gồm: đã làm gì; kết quả test dán nguyên văn; ảnh hai kích thước; chỗ khác mẫu và vì sao; chỗ chưa chắc; mục "Đáng học" gồm 3 đặc điểm của Prolog bạn đã dùng, chỉ đúng file và dòng, và viết bằng JavaScript thì khác thế nào.
8. **Chờ CI.** Đỏ thì đọc log và sửa. Đỏ quá 3 lần thì dừng, tóm tắt cho tôi.

Không tự merge, không `push --force`, không đụng repo khác, không đổi cài đặt repo. Không nói test đã qua nếu chưa chạy.

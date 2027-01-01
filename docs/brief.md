# Tủ Lạnh Biết Luật: Food and Drink

Khai trong tủ còn gì, hệ thống suy luận ra món nấu được và giải thích vì sao.

> Sinh từ `web-ci/catalog`. Muốn đổi bản sắc thì sửa catalog rồi sinh lại, đừng sửa tay ở đây.

## Lát cắt đầu tiên (làm xong mới được mở rộng)
15 nguyên liệu, 8 món và câu trả lời “vì sao?”

## Tính năng chữ ký
Bấm “vì sao?” để xem chuỗi luật dẫn tới món được gợi ý

Hành động đầu tiên người dùng làm khi mở trang: **Bỏ đồ vào tủ**.

## Business
Nhóm bếp núc bán gói thực đơn và quảng cáo nguyên liệu. Nỗi đau thật là đồ hỏng trong tủ.

Luật nghiệp vụ, mỗi luật phải có ít nhất một test mang đúng tên luật:
1. Ưu tiên món dùng đồ sắp hết hạn
2. Thay nguyên liệu chỉ khi luật cho phép
3. Món chứa thứ người dùng tránh thì loại hẳn, không chỉ xếp sau

Thuật ngữ cần học: Truy vấn logic, Backtracking, Food waste, Định lượng khẩu phần

## Tính năng
- Kéo đồ vào tủ
- Lọc món không ăn được
- Đổi khẩu phần
- Danh sách thiếu gì

## Kỹ thuật
| Phần | Chọn |
|---|---|
| Ngôn ngữ chính | Prolog |
| Frontend | Alpine.js |
| Backend | Luật Prolog chạy trong trình duyệt bằng Tau Prolog hoặc SWI-Prolog WASM |
| Nơi chạy | Trình duyệt (WASM hoặc JS) |
| Database | Cơ sở tri thức Prolog |
| Mô hình dữ liệu | ingredient, recipe, substitute, expires, avoids |
| Kiến trúc | Logic programming: viết luật, máy tự tìm lời giải |
| Dữ liệu | Tự nhập 40 món Việt; Open Food Facts (ODbL) cho nguyên liệu |

## Thiết kế
| Phần | Chọn |
|---|---|
| Ẩn dụ | Tủ lạnh mở cửa, giấy nhớ dán bên ngoài |
| Bố cục | Mặt cắt tủ lạnh có kệ, món hiện thành giấy nhớ trên cửa |
| Điều hướng | Mở và đóng cửa tủ |
| Font | Mali |
| Màu nền, chữ, chính, nhấn | #e6f4f7 · #17323b · #f2b705 · #e0455e |
| Chuyển động | Cửa tủ mở, đồ rơi nhẹ vào kệ |

Học UX từ: SuperCook (tìm món theo đồ đang có); Cookpad (công thức đời thường, chữ ngắn)

## Cấm ở trang này
Không làm lưới ảnh món ăn có tim và sao

## Học được gì
Unification, cut, tư duy khai báo thay cho mệnh lệnh

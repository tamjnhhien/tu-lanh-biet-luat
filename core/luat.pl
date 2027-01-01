% Luật suy luận tối giản để thử đường ống Tau Prolog -> dist/core.js.
:- use_module(library(lists)).
:- dynamic(trong_tu/3).
:- dynamic(tranh/1).

% Thử lấy danh sách tất cả nguyên liệu trong cơ sở tri thức.
danh_muc_nguyen_lieu(Ds) :-
    findall(nl(Id, Ten, Dv), nguyen_lieu(Id, Ten, Dv), Ds).

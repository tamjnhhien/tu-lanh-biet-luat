import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createKitchen } from "../dist/core.js";

const expectedCases = JSON.parse(
  fs.readFileSync(new URL("../docs/design/expected.json", import.meta.url), "utf8"),
);

let kitchen;
test.before(async () => {
  kitchen = await createKitchen();
});

test("du-lieu.pl trong core giữ nguyên như docs/design/du-lieu.pl", () => {
  const src = fs.readFileSync(new URL("../docs/design/du-lieu.pl", import.meta.url), "utf8");
  const copy = fs.readFileSync(new URL("./du-lieu.pl", import.meta.url), "utf8");
  assert.equal(copy, src);
});

test("catalog() trả đúng 15 nguyên liệu, 7 nhóm, 8 món theo thứ tự du-lieu.pl", () => {
  const cat = kitchen.catalog();
  assert.equal(cat.items.length, 15);
  assert.equal(cat.groups.length, 7);
  assert.equal(cat.dishes.length, 8);
  assert.deepEqual(cat.items[0], { id: "trung", name: "Trứng gà", unit: "quả" });
  assert.deepEqual(cat.items[14], { id: "gung", name: "Gừng", unit: "g" });
  assert.deepEqual(cat.groups[0], { id: "heo", name: "thịt heo" });
  assert.deepEqual(cat.dishes[0], { id: "thit_kho", name: "Thịt kho trứng" });
  assert.deepEqual(cat.dishes[7], { id: "rau_xao", name: "Rau muống xào bò" });
});

// === 3 luật nghiệp vụ trong docs/brief.md (mỗi luật có ca đúng và ca cố tình vi phạm) ===

test("Ưu tiên món dùng đồ sắp hết hạn — ca đúng: món dùng đồ sắp hỏng đứng trước món đồ tươi", async () => {
  const res = await kitchen.suggest({
    people: 1,
    avoids: [],
    items: [
      { id: "ga", amount: 200, daysLeft: 1 },
      { id: "gung", amount: 20, daysLeft: 10 },
      { id: "bo", amount: 200, daysLeft: 9 },
      { id: "hanh_tay", amount: 100, daysLeft: 12 },
    ],
  });
  assert.equal(res.ok, true);
  const cookable = res.dishes.filter((d) => d.status === "COOKABLE");
  assert.equal(cookable[0].id, "ga_kho");
  assert.deepEqual(cookable[0].rescues, [{ item: "ga", daysLeft: 1 }]);
  assert.equal(cookable[1].id, "bo_xao");
  assert.deepEqual(cookable[1].rescues, []);
});

test("Ưu tiên món dùng đồ sắp hết hạn — ca vi phạm: đồ đã hỏng (< 0) không được tính là cứu đồ", async () => {
  const res = await kitchen.suggest({
    people: 1,
    avoids: [],
    items: [
      { id: "ga", amount: 200, daysLeft: -1 },
      { id: "gung", amount: 20, daysLeft: 10 },
      { id: "bo", amount: 200, daysLeft: 9 },
      { id: "hanh_tay", amount: 100, daysLeft: 12 },
    ],
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.spoiled, ["ga"]);
  const gaKho = res.dishes.find((d) => d.id === "ga_kho");
  assert.equal(gaKho.status, "MISSING");
  assert.deepEqual(gaKho.rescues, []);
  assert.equal(res.dishes[0].id, "bo_xao");
});

test("Thay nguyên liệu chỉ khi luật cho phép — ca đúng: cơm chiên thay hành lá hỏng bằng hành tây", async () => {
  const q = {
    people: 2,
    avoids: [],
    items: [
      { id: "com", amount: 3, daysLeft: 2 },
      { id: "trung", amount: 4, daysLeft: 5 },
      { id: "hanh_la", amount: 4, daysLeft: -1 },
      { id: "hanh_tay", amount: 100, daysLeft: 10 },
    ],
  };
  const res = await kitchen.suggest(q);
  assert.equal(res.ok, true);
  const comChien = res.dishes.find((d) => d.id === "com_chien");
  assert.equal(comChien.status, "COOKABLE");
  assert.deepEqual(comChien.uses, [
    { item: "com", amount: 2 },
    { item: "trung", amount: 2 },
    { item: "hanh_tay", amount: 40, insteadOf: "hanh_la" },
  ]);
  const ex = await kitchen.explain(q, "com_chien");
  assert.equal(ex.ok, true);
  assert.equal(ex.proof[0][0], "nau_duoc");
  assert.deepEqual(ex.proof[1][2][0], ["thay", "hanh_la", "hanh_tay"]);
});

test("Thay nguyên liệu chỉ khi luật cho phép — ca vi phạm: đậu hũ sốt cà không có luật thay hành lá thì phải thiếu", async () => {
  const res = await kitchen.suggest({
    people: 2,
    avoids: [],
    items: [
      { id: "dau_hu", amount: 3, daysLeft: 2 },
      { id: "ca_chua", amount: 3, daysLeft: 4 },
      { id: "hanh_la", amount: 4, daysLeft: -1 },
      { id: "hanh_tay", amount: 200, daysLeft: 10 },
    ],
  });
  assert.equal(res.ok, true);
  const dauSot = res.dishes.find((d) => d.id === "dau_sot");
  assert.equal(dauSot.status, "MISSING");
  assert.deepEqual(dauSot.missing, [{ item: "hanh_la", amount: 2 }]);
  assert.equal(dauSot.uses.some((u) => u.item === "hanh_tay"), false);
});

test("Món chứa thứ người dùng tránh thì loại hẳn, không chỉ xếp sau — ca đúng: tránh thịt heo loại thịt kho và tôm rang", async () => {
  const res = await kitchen.suggest({
    people: 2,
    avoids: ["heo"],
    items: [
      { id: "heo", amount: 500, daysLeft: 1 },
      { id: "trung", amount: 4, daysLeft: 5 },
      { id: "nuoc_dua", amount: 500, daysLeft: 5 },
      { id: "tom", amount: 300, daysLeft: 1 },
      { id: "hanh_la", amount: 5, daysLeft: 2 },
    ],
  });
  assert.equal(res.ok, true);
  for (const id of ["thit_kho", "tom_rang"]) {
    const dish = res.dishes.find((d) => d.id === id);
    assert.equal(dish.status, "EXCLUDED");
    assert.deepEqual(dish.uses, []);
    assert.deepEqual(dish.missing, []);
    assert.deepEqual(dish.rescues, []);
    assert.deepEqual(dish.blockedBy, [{ item: "heo", group: "heo" }]);
  }
  assert.deepEqual(
    res.dishes.slice(-2).map((d) => d.id),
    ["thit_kho", "tom_rang"],
  );
});

test("Món chứa thứ người dùng tránh thì loại hẳn, không chỉ xếp sau — ca vi phạm: tránh cả trứng và heo không được thay trứng bằng lạp xưởng", async () => {
  const q = {
    people: 1,
    avoids: ["trung", "heo"],
    items: [
      { id: "com", amount: 3, daysLeft: 1 },
      { id: "lap_xuong", amount: 200, daysLeft: 10 },
      { id: "hanh_la", amount: 4, daysLeft: 2 },
    ],
  };
  const res = await kitchen.suggest(q);
  assert.equal(res.ok, true);
  const comChien = res.dishes.find((d) => d.id === "com_chien");
  assert.equal(comChien.status, "EXCLUDED");
  assert.deepEqual(comChien.uses, []);
  assert.deepEqual(comChien.blockedBy, [{ item: "trung", group: "trung" }]);
  const ex = await kitchen.explain(q, "com_chien");
  assert.equal(ex.ok, true);
  assert.deepEqual(ex.proof[0], ["loai", "com_chien"]);
});

// === Các ca kiểm tra biên, bảo mật và cô lập trạng thái ===

test("Kiểm từng mã lỗi và đúng thứ tự kiểm đầu vào", async () => {
  // BAD_INPUT
  for (const bad of [null, undefined, 42, "abc", [], {}, { items: "x", people: 2, avoids: [] }, { items: [], people: 2, avoids: "x" }, { items: [null], people: 2, avoids: [] }]) {
    assert.deepEqual(await kitchen.suggest(bad), { ok: false, error: "BAD_INPUT" });
  }
  // BAD_INPUT thắng BAD_PEOPLE
  assert.deepEqual(await kitchen.suggest({ items: "x", people: 99, avoids: [] }), { ok: false, error: "BAD_INPUT" });

  // BAD_PEOPLE
  for (const p of [0, -1, 13, 1.5, NaN, Infinity, "2", null]) {
    assert.deepEqual(await kitchen.suggest({ items: [], people: p, avoids: [] }), { ok: false, error: "BAD_PEOPLE" });
  }
  // BAD_PEOPLE thắng UNKNOWN_ITEM
  assert.deepEqual(
    await kitchen.suggest({ items: [{ id: "khong_ton_tai", amount: 1, daysLeft: 1 }], people: 0, avoids: [] }),
    { ok: false, error: "BAD_PEOPLE" },
  );

  // UNKNOWN_ITEM
  assert.deepEqual(
    await kitchen.suggest({ items: [{ id: "thit_cuu", amount: 100, daysLeft: 2 }], people: 2, avoids: [] }),
    { ok: false, error: "UNKNOWN_ITEM" },
  );
  // UNKNOWN_ITEM thắng BAD_AMOUNT
  assert.deepEqual(
    await kitchen.suggest({ items: [{ id: "thit_cuu", amount: -10, daysLeft: 9999 }], people: 2, avoids: [] }),
    { ok: false, error: "UNKNOWN_ITEM" },
  );

  // DUPLICATE_ITEM
  assert.deepEqual(
    await kitchen.suggest({
      items: [
        { id: "trung", amount: 2, daysLeft: 3 },
        { id: "trung", amount: 0, daysLeft: 9999 },
      ],
      people: 2,
      avoids: [],
    }),
    { ok: false, error: "DUPLICATE_ITEM" },
  );

  // BAD_AMOUNT
  for (const amt of [0, -1, 100001, 2.5, NaN, "10"]) {
    assert.deepEqual(
      await kitchen.suggest({ items: [{ id: "trung", amount: amt, daysLeft: 3 }], people: 2, avoids: [] }),
      { ok: false, error: "BAD_AMOUNT" },
    );
  }
  // BAD_AMOUNT thắng BAD_DAYS
  assert.deepEqual(
    await kitchen.suggest({ items: [{ id: "trung", amount: 0, daysLeft: -999 }], people: 2, avoids: [] }),
    { ok: false, error: "BAD_AMOUNT" },
  );

  // BAD_DAYS
  for (const d of [-366, 3651, 0.5, NaN, "1"]) {
    assert.deepEqual(
      await kitchen.suggest({ items: [{ id: "trung", amount: 2, daysLeft: d }], people: 2, avoids: [] }),
      { ok: false, error: "BAD_DAYS" },
    );
  }
  // Thứ tự từng item: lỗi ở item 0 (BAD_DAYS) thắng lỗi ở item 1 (UNKNOWN_ITEM)
  assert.deepEqual(
    await kitchen.suggest({
      items: [
        { id: "trung", amount: 2, daysLeft: -500 },
        { id: "khong_co", amount: 2, daysLeft: 1 },
      ],
      people: 2,
      avoids: [],
    }),
    { ok: false, error: "BAD_DAYS" },
  );
  // BAD_DAYS thắng UNKNOWN_GROUP
  assert.deepEqual(
    await kitchen.suggest({
      items: [{ id: "trung", amount: 2, daysLeft: 9999 }],
      people: 2,
      avoids: ["khong_co"],
    }),
    { ok: false, error: "BAD_DAYS" },
  );

  // UNKNOWN_GROUP
  assert.deepEqual(
    await kitchen.suggest({ items: [], people: 2, avoids: ["sua"] }),
    { ok: false, error: "UNKNOWN_GROUP" },
  );
  // UNKNOWN_GROUP thắng UNKNOWN_DISH trong explain
  assert.deepEqual(
    await kitchen.explain({ items: [], people: 2, avoids: ["sua"] }, "mon_la"),
    { ok: false, error: "UNKNOWN_GROUP" },
  );

  // UNKNOWN_DISH
  assert.deepEqual(
    await kitchen.explain({ items: [], people: 2, avoids: [] }, "pho_bo"),
    { ok: false, error: "UNKNOWN_DISH" },
  );
  assert.deepEqual(
    await kitchen.explain({ items: [], people: 2, avoids: [] }, 123),
    { ok: false, error: "UNKNOWN_DISH" },
  );

  // Nhóm lặp lại trong avoids được coi như một
  const single = await kitchen.suggest({ items: [], people: 2, avoids: ["heo"] });
  const dup = await kitchen.suggest({ items: [], people: 2, avoids: ["heo", "heo"] });
  assert.equal(dup.ok, true);
  assert.deepEqual(dup, single);
});

test("Id độc như 'trung), halt' bị chặn ngay ở lớp kiểm đầu vào", async () => {
  assert.deepEqual(
    await kitchen.suggest({
      items: [{ id: "trung), halt", amount: 2, daysLeft: 2 }],
      people: 2,
      avoids: [],
    }),
    { ok: false, error: "UNKNOWN_ITEM" },
  );
  assert.deepEqual(
    await kitchen.suggest({
      items: [],
      people: 2,
      avoids: ["heo), halt"],
    }),
    { ok: false, error: "UNKNOWN_GROUP" },
  );
  assert.deepEqual(
    await kitchen.explain({ items: [], people: 2, avoids: [] }, "thit_kho), halt"),
    { ok: false, error: "UNKNOWN_DISH" },
  );
});

test("Tủ rỗng: không nấu được món nào, không hỏng đồ, trả đủ 8 món MISSING", async () => {
  const res = await kitchen.suggest({ items: [], people: 2, avoids: [] });
  assert.equal(res.ok, true);
  assert.deepEqual(res.spoiled, []);
  assert.equal(res.dishes.length, 8);
  assert.equal(res.dishes.every((d) => d.status === "MISSING"), true);
});

test("Đồ hết hạn đúng hôm nay (daysLeft = 0) vẫn dùng được và được cứu", async () => {
  const q = {
    people: 1,
    avoids: [],
    items: [
      { id: "ga", amount: 200, daysLeft: 0 },
      { id: "gung", amount: 15, daysLeft: 10 },
    ],
  };
  const res = await kitchen.suggest(q);
  assert.equal(res.ok, true);
  assert.deepEqual(res.spoiled, []);
  const gaKho = res.dishes.find((d) => d.id === "ga_kho");
  assert.equal(gaKho.status, "COOKABLE");
  assert.deepEqual(gaKho.rescues, [{ item: "ga", daysLeft: 0 }]);
  const ex = await kitchen.explain(q, "ga_kho");
  assert.equal(ex.ok, true);
  assert.deepEqual(ex.proof[0], ["nau_duoc", "ga_kho"]);
});

test("Đảo thứ tự items và avoids thì kết quả suggest và explain không đổi", async () => {
  const base = expectedCases[15].input;
  const rev = {
    people: base.people,
    items: [...base.items].reverse(),
    avoids: [...base.avoids].reverse(),
  };
  const r1 = await kitchen.suggest(base);
  const r2 = await kitchen.suggest(rev);
  assert.equal(r1.ok, true);
  assert.deepEqual(r2, r1);
  for (const dish of kitchen.catalog().dishes) {
    const e1 = await kitchen.explain(base, dish.id);
    const e2 = await kitchen.explain(rev, dish.id);
    assert.equal(e1.ok, true);
    assert.deepEqual(e2, e1);
  }
});

test("Hai lần hỏi liên tiếp không lẫn sự thật của nhau", async () => {
  const first = await kitchen.suggest({
    people: 1,
    avoids: ["heo", "trung"],
    items: [
      { id: "ga", amount: 500, daysLeft: 1 },
      { id: "gung", amount: 50, daysLeft: 5 },
      { id: "bo", amount: 500, daysLeft: 2 },
      { id: "hanh_tay", amount: 200, daysLeft: 5 },
    ],
  });
  assert.equal(first.ok, true);
  assert.equal(first.dishes.find((d) => d.id === "thit_kho").status, "EXCLUDED");

  const second = await kitchen.suggest({
    people: 1,
    avoids: [],
    items: [],
  });
  assert.equal(second.ok, true);
  assert.equal(second.dishes.every((d) => d.status === "MISSING"), true);
  assert.equal(second.dishes.find((d) => d.id === "ga_kho").uses.length, 0);
  assert.equal(second.dishes.find((d) => d.id === "thit_kho").status, "MISSING");
});

// === Khớp trọn vẹn docs/design/expected.json ===

test("Khớp cả 200 ca result trong docs/design/expected.json", async () => {
  assert.equal(expectedCases.length, 200);
  for (let i = 0; i < expectedCases.length; i++) {
    const c = expectedCases[i];
    const actual = await kitchen.suggest(c.input);
    assert.equal(actual.ok, true, `Ca #${i} phải ok`);
    assert.deepEqual(
      { dishes: actual.dishes, spoiled: actual.spoiled },
      c.result,
      `Ca #${i} lệch result`,
    );
  }
});

test("Khớp toàn bộ proofs của 60 ca đầu (480 chuỗi) trong docs/design/expected.json", async () => {
  let checked = 0;
  for (let i = 0; i < 60; i++) {
    const c = expectedCases[i];
    assert.ok(c.proofs, `Ca #${i} phải có proofs`);
    for (const [dishId, expectedProof] of Object.entries(c.proofs)) {
      const actual = await kitchen.explain(c.input, dishId);
      assert.equal(actual.ok, true, `Ca #${i} món ${dishId} phải ok`);
      assert.deepEqual(actual.proof, expectedProof, `Ca #${i} món ${dishId} lệch proof`);
      checked++;
    }
  }
  assert.equal(checked, 480);
});

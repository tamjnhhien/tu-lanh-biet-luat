import pl from "tau-prolog/modules/core.js";
import lists from "tau-prolog/modules/lists.js";
import duLieu from "./du-lieu.pl";
import luat from "./luat.pl";

lists(pl);

const STEP_LIMIT = 200000;
const BASE_PROGRAM = `${duLieu}\n${luat}\n`;

function consultProgram(session, program) {
  return new Promise((resolve, reject) => {
    session.consult(program, {
      text: true,
      script: false,
      html: false,
      url: false,
      file: false,
      success: resolve,
      error: (err) => reject(new Error(`Prolog consult error: ${err}`)),
    });
  });
}

function queryOnce(session, goal) {
  return new Promise((resolve, reject) => {
    session.query(goal, {
      success: () => {
        session.answer({
          success: (ans) => resolve({ status: "success", answer: ans }),
          fail: () => resolve({ status: "fail" }),
          error: (err) => reject(new Error(`Prolog runtime error: ${err}`)),
          limit: () => reject(new Error("Prolog step limit exceeded")),
        });
      },
      error: (err) => reject(new Error(`Prolog query error: ${err}`)),
    });
  });
}

function termToJs(term) {
  if (!term) return null;
  if (pl.type.is_number(term)) return term.value;
  if (pl.type.is_atom(term)) return term.id === "[]" ? [] : term.id;
  if (pl.type.is_term(term)) {
    if (term.id === "[]" && term.args.length === 0) return [];
    if (term.id === "." && term.args.length === 2) {
      const out = [];
      let cur = term;
      while (pl.type.is_term(cur) && cur.id === "." && cur.args.length === 2) {
        out.push(termToJs(cur.args[0]));
        cur = cur.args[1];
      }
      return out;
    }
    return { functor: term.id, args: term.args.map(termToJs) };
  }
  return String(term);
}

function useTermToJson(t) {
  const obj = { item: t.args[0], amount: t.args[1] };
  if (t.args[2] !== "none") obj.insteadOf = t.args[2];
  return obj;
}

function dishTermToJson(t) {
  // mon_kq(Id, Status, Rescues, Uses, Missing, Blocked)
  const [id, status, rescues, uses, missing, blocked] = t.args;
  return {
    id,
    status,
    rescues: rescues.map((r) => ({ item: r.args[0], daysLeft: r.args[1] })),
    uses: uses.map(useTermToJson),
    missing: missing.map(useTermToJson),
    blockedBy: blocked.map((b) => ({ item: b.args[0], group: b.args[1] })),
  };
}

function proofTermToJson(t) {
  // proof(GoalTerm, ChildrenList)
  const goalTerm = t.args[0];
  const children = t.args[1];
  return [[goalTerm.functor, ...goalTerm.args], children.map(proofTermToJson)];
}

export async function createKitchen() {
  const session = pl.create(STEP_LIMIT);
  await consultProgram(session, BASE_PROGRAM);

  const catRes = await queryOnce(session, "danh_muc(DsNL, DsNhom, DsMon).");
  if (catRes.status !== "success") {
    throw new Error("Không đọc được danh mục từ cơ sở tri thức Prolog");
  }

  const itemsCatalog = termToJs(catRes.answer.lookup("DsNL")).map((t) => ({
    id: t.args[0],
    name: t.args[1],
    unit: t.args[2],
  }));
  const groupsCatalog = termToJs(catRes.answer.lookup("DsNhom")).map((t) => ({
    id: t.args[0],
    name: t.args[1],
  }));
  const dishesCatalog = termToJs(catRes.answer.lookup("DsMon")).map((t) => ({
    id: t.args[0],
    name: t.args[1],
  }));

  const validItems = new Set(itemsCatalog.map((x) => x.id));
  const validGroups = new Set(groupsCatalog.map((x) => x.id));
  const validDishes = new Set(dishesCatalog.map((x) => x.id));

  // Hàng đợi tuần tự để hai lệnh gọi đồng thời không ghi đè sự thật dynamic của nhau.
  let queue = Promise.resolve();
  function runExclusive(fn) {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  }

  function validateQuestion(q) {
    if (q === null || typeof q !== "object" || Array.isArray(q)) {
      return { ok: false, error: "BAD_INPUT" };
    }
    if (!Array.isArray(q.items) || !Array.isArray(q.avoids)) {
      return { ok: false, error: "BAD_INPUT" };
    }
    if (!Number.isInteger(q.people) || q.people < 1 || q.people > 12) {
      return { ok: false, error: "BAD_PEOPLE" };
    }

    const seen = new Set();
    const cleanItems = [];
    for (const item of q.items) {
      if (item === null || typeof item !== "object" || Array.isArray(item)) {
        return { ok: false, error: "BAD_INPUT" };
      }
      if (typeof item.id !== "string" || !validItems.has(item.id)) {
        return { ok: false, error: "UNKNOWN_ITEM" };
      }
      if (seen.has(item.id)) {
        return { ok: false, error: "DUPLICATE_ITEM" };
      }
      seen.add(item.id);
      if (!Number.isInteger(item.amount) || item.amount < 1 || item.amount > 100000) {
        return { ok: false, error: "BAD_AMOUNT" };
      }
      if (!Number.isInteger(item.daysLeft) || item.daysLeft < -365 || item.daysLeft > 3650) {
        return { ok: false, error: "BAD_DAYS" };
      }
      cleanItems.push({ id: item.id, amount: item.amount, daysLeft: item.daysLeft });
    }

    const cleanAvoids = [];
    const seenGroups = new Set();
    for (const g of q.avoids) {
      if (typeof g !== "string" || !validGroups.has(g)) {
        return { ok: false, error: "UNKNOWN_GROUP" };
      }
      if (!seenGroups.has(g)) {
        seenGroups.add(g);
        cleanAvoids.push(g);
      }
    }

    return { ok: true, people: q.people, items: cleanItems, avoids: cleanAvoids };
  }

  // Xóa sạch sự thật của lần hỏi trước rồi nạp mới bằng một truy vấn duy nhất để giữ tốc độ nhanh.
  function buildLoadPrefix(items, avoids) {
    const parts = ["retractall(trong_tu(_,_,_))", "retractall(tranh(_))"];
    for (const it of items) {
      parts.push(`assertz(trong_tu(${it.id},${it.amount},${it.daysLeft}))`);
    }
    for (const g of avoids) {
      parts.push(`assertz(tranh(${g}))`);
    }
    return parts.join(", ");
  }

  return {
    catalog() {
      return {
        items: itemsCatalog.map((x) => ({ ...x })),
        groups: groupsCatalog.map((x) => ({ ...x })),
        dishes: dishesCatalog.map((x) => ({ ...x })),
      };
    },

    async suggest(q) {
      const v = validateQuestion(q);
      if (!v.ok) return v;
      return runExclusive(async () => {
        try {
          const goal = `${buildLoadPrefix(v.items, v.avoids)}, goi_y(${v.people}, DsMon, DsHong).`;
          const res = await queryOnce(session, goal);
          if (res.status !== "success") return { ok: false, error: "BAD_INPUT" };
          const rawDishes = termToJs(res.answer.lookup("DsMon"));
          const rawSpoiled = termToJs(res.answer.lookup("DsHong"));
          return {
            ok: true,
            dishes: rawDishes.map(dishTermToJson),
            spoiled: rawSpoiled,
          };
        } catch {
          return { ok: false, error: "BAD_INPUT" };
        }
      });
    },

    async explain(q, dish) {
      const v = validateQuestion(q);
      if (!v.ok) return v;
      if (typeof dish !== "string" || !validDishes.has(dish)) {
        return { ok: false, error: "UNKNOWN_DISH" };
      }
      return runExclusive(async () => {
        try {
          const goal = `${buildLoadPrefix(v.items, v.avoids)}, giai_thich(${v.people}, ${dish}, Proof).`;
          const res = await queryOnce(session, goal);
          if (res.status !== "success") return { ok: false, error: "BAD_INPUT" };
          const rawProof = termToJs(res.answer.lookup("Proof"));
          return {
            ok: true,
            proof: proofTermToJson(rawProof),
          };
        } catch {
          return { ok: false, error: "BAD_INPUT" };
        }
      });
    },
  };
}

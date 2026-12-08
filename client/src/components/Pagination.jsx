import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const PAGE_SIZE = 10;

// Cuts a list into pages of 10. `resetKey` changes (search, filter) -> back to page 1.
export function usePaged(list, resetKey) {
  const [page, setPage] = useState(1);

  useEffect(() => { setPage(1); }, [resetKey]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const current = Math.min(page, pages); // after a delete the last page may vanish
  const rows = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return { rows, page: current, pages, setPage, total: list.length };
}

// 1 ... 4 5 6 ... 12
function pageNumbers(page, pages) {
  const set = new Set([1, pages, page - 1, page, page + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push('...' + n);
    out.push(n);
  });
  return out;
}

export default function Pagination({ page, pages, total, setPage }) {
  if (total <= PAGE_SIZE) return null; // everything fits on one page

  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, flexWrap: 'wrap', gap: 8 }}>
      <span className="muted small-text">Showing {from}-{to} of {total}</span>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <button className="small secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
          <ChevronLeft size={14} /> Prev
        </button>
        {pageNumbers(page, pages).map((n) =>
          typeof n === 'string' ? (
            <span key={n} className="muted">...</span>
          ) : (
            <button key={n} className={n === page ? 'small' : 'small secondary'} onClick={() => setPage(n)}>
              {n}
            </button>
          )
        )}
        <button className="small secondary" disabled={page === pages} onClick={() => setPage(page + 1)}>
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui/primitives';

export function usePage<T>(rows: T[], page: number, size = 15) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const p = Math.min(Math.max(1, page), pages);
  return { slice: rows.slice((p - 1) * size, p * size), pages, page: p, from: rows.length ? (p - 1) * size + 1 : 0, to: Math.min(rows.length, p * size) };
}

export function Pager({ page, pages, from, to, total, onPage }: { page: number; pages: number; from: number; to: number; total: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[13px] text-ink-2">
      <span className="tabular">
        {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="ghost" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page" icon={<ChevronLeft className="h-4 w-4" aria-hidden />} />
        <span className="tabular px-1">
          Page {page} of {pages}
        </span>
        <Button size="sm" variant="ghost" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page" icon={<ChevronRight className="h-4 w-4" aria-hidden />} />
      </div>
    </nav>
  );
}

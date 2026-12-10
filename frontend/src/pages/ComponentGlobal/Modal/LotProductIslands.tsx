import React from 'react'

interface Props {
  lotNo: string
  productName: string
}

/** Dynamic-Island capsules (LOT with glowing dot, PRODUCT). Wraps on narrow screens. */
export const LotProductIslands: React.FC<Props> = ({ lotNo, productName }) => (
  <div className="flex flex-wrap gap-2">
    {[
      { label: 'Lot', value: lotNo, dot: true },
      { label: 'Product', value: productName, dot: false },
    ].map((c) => (
      <div
        key={c.label}
        className="inline-flex max-w-full min-w-0 items-center gap-2.5 rounded-full bg-[#16140F] py-[9px] pl-3 pr-[18px] text-[#F4F0FA] shadow-[0_10px_28px_-8px_rgb(0_0_0/0.55),inset_0_0_0_1px_rgb(255_255_255/0.12)] in-data-[theme=Dark-Purple]:bg-[#07040B] in-data-[theme=dark]:bg-[#07040B]"
      >
        {c.dot && (
          <span
            className="size-[9px] shrink-0 rounded-full bg-success"
            style={{ boxShadow: '0 0 10px var(--color-success)' }}
            aria-hidden="true"
          />
        )}
        <div className="min-w-0">
          <small className="block text-[10px] font-semibold uppercase leading-tight tracking-widest text-[#B9AECE]">
            {c.label}
          </small>
          <b className="block break-all font-mono text-sm font-semibold">{c.value || '-'}</b>
        </div>
      </div>
    ))}
  </div>
)

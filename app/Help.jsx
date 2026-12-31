import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info, ChevronRight } from "lucide-react";
import { contributors, statusFor } from "./marketHelp.mjs";

const tips = {
  "United States": "US equity exposure, including IVV and the US portion of NDQ.",
  "Developed ex-US & AU": "Developed markets outside the US and Australia, such as Japan, Canada and the UK. EXUS is an example.",
  "Australia": "Australian shares held directly, such as CBA, or through funds such as IOZ.",
  "Emerging & Frontier Markets": "This category combines emerging markets such as India, Taiwan and South Korea with frontier markets such as Kazakhstan. It includes BEMG and parts of mixed funds.",
  "Precious metals": "Exposure to metals such as gold and silver. Mining shares count toward their equity markets.",
  "Other Commodities": "Physical commodities outside precious metals. For example, URNM holds the Sprott Physical Uranium Trust. Uranium mining shares count toward their equity markets.",
  Unclassified: "Cash and any share of a holding without a confirmed allocation. For example, assigning 98% leaves 2% here.",
  "Market exposure": "Each holding contributes its portfolio weight multiplied by its allocation to the market. A 10% holding with 40% in Australia contributes 4% of the portfolio. Only priced holdings count.",
  Target: "Within one percentage point of the target counts as on target. For 10%, that means 9% to 11%. Below that is underweight and above is overweight. Zero or blank means no target for these indicators.",
  "Return on cost": "Unrealised gain divided by known cost. A gain of 20 on a cost of 100 gives 20%. A zero-cost holding has no individual percentage return.",
  "Unrealised gain": "Current value less the cost of holdings you still own. A holding bought for 100 and now worth 120 has a gain of 20. Missing prices or costs are excluded.",
  "Daily gain / loss": "Change between consecutive Sydney daily snapshots after adjusting for trades. If value rises by 120 and you added 100, the gain is 20.",
  "Price CAGR": "Compound annual growth rate of the investment price, excluding dividends. A price rising from 100 to 121 in two years grew 10% a year.",
  "Value CAGR": "Compound annual growth rate of total value, including purchases and sales. Growth from 100 to 121 over two years is 10% a year, even if deposits helped.",
  "CAGR since start": "Annual growth calculated by compounding recorded period returns. Two years of 10% growth gives 21% cumulative growth and a 10% CAGR.",
  XIRR: "Annualised return using the amounts and dates of your cash flows. A contribution in December has less time to earn a return than one in January.",
  "Dividend yield": "Estimated distributions for the selected period divided by current equity value, using current units. A distribution of 3 per unit at a price of 100 gives 3% for that period.",
  "Franking credits": "Australian company tax already paid and attached to a dividend. For example, a dividend of 70 may carry a credit of 30. The credit is recorded separately from cash income.",
  Core: "The main holdings in your long-term strategy. For example, broad index funds such as IVV and IOZ.",
  Satellite: "Holdings outside your core allocation, often focused on a theme or sector. SEMI is one example.",
  "Core vs Satellite": "Core holdings form your long-term base, such as IVV. Satellite holdings add specific exposures, such as SEMI. Change the grouping in Holdings.",
};

export function Help({ topic }) {
  const id = useId();
  const trigger = useRef(null);
  const [mode, set] = useState("");
  const open = !!mode;
  useEffect(() => {
    if (!open) return;
    const close = () => set("");
    const outside = e => { if (!trigger.current?.contains(e.target)) close(); };
    const escape = e => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);
  const rect = open && trigger.current?.getBoundingClientRect();
  const style = rect && {
    left: Math.max(12, Math.min(rect.left - 24, window.innerWidth - 300)),
    ...(rect.bottom + 185 < window.innerHeight
      ? { top: rect.bottom + 5 } : { bottom: window.innerHeight - rect.top + 5 }),
  };
  return <>
    <button ref={trigger} className="helpIcon" type="button" aria-label={"About " + topic}
      aria-describedby={open ? id : undefined}
      onPointerEnter={e => { if (e.pointerType === "mouse" && !open) set("hover"); }}
      onPointerLeave={() => { if (mode === "hover") set(""); }}
      onFocus={e => { if (e.target.matches(":focus-visible")) set("focus"); }}
      onBlur={() => set("")}
      onClick={() => set(mode === "pinned" ? "" : "pinned")}>
      <Info aria-hidden="true" />
    </button>
    {rect && createPortal(<span id={id} role="tooltip" className="helpTip" style={style}>
      <strong>{topic}</strong>{tips[topic]}
    </span>, document.body)}
  </>;
}

export function Indicator({ actual, target }) {
  const status = statusFor(actual, target);
  return <span className="allocationStatus" data-status={status}>{status}</span>;
}

const percent = n => Number.isFinite(n) ? (n > 0 && n < 0.005 ? "<0.01%" : n.toFixed(2) + "%") : "—";

export function MarketRow({ market, index, rows, mix, total, target }) {
  const [expanded, toggle] = useState(false);
  const id = useId();
  const actual = total ? market.value / total * 100 : null;
  const items = expanded ? contributors(rows, mix, index, total) : [];
  return <div className="marketBlock">
    <div className="market">
      <div>
        <div className="marketName">
          <button type="button" aria-controls={id} aria-expanded={expanded} onClick={() => toggle(!expanded)}>
            <ChevronRight aria-hidden="true" />{market.name}
          </button>
          <Help topic={market.name} />
        </div>
        <div className="meter"><div style={{width: (actual ?? 0) + "%"}} /></div>
        <Indicator actual={actual} target={target} />
      </div>
      <span>{percent(actual)}</span><span>{percent(target)}</span>
    </div>
    <div hidden={!expanded} id={id} className="marketParts">
      {items.length ? <>
        <div><span>Holding</span><span>Within holding</span><span>Of portfolio</span></div>
        {items.map(item => <div key={item.id}>
          <strong>{item.id}</strong><span>{percent(item.weight)}</span><span>{percent(item.share)}</span>
        </div>)}
      </> : "No priced holdings contribute to this category."}
    </div>
  </div>;
}

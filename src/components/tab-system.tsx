"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface Tab {
  id: string;
  title: string;
  type: "hexdump" | "map";
  closeable: boolean;
  data?: any;
}

interface TabSystemProps {
  tabs: Tab[];
  activeTabId: string;
  onTabChange: (tabId: string) => void;
  onTabClose: (tabId: string) => void;
  onScrollbarChange?: (hasScrollbar: boolean) => void;
}

export function TabSystem({ tabs, activeTabId, onTabChange, onTabClose, onScrollbarChange }: TabSystemProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeTabRef = useRef<HTMLDivElement>(null);
  const [hasScrollbar, setHasScrollbar] = useState(false);

  // Check if scrollbar is visible
  useEffect(() => {
    const checkScrollbar = () => {
      if (containerRef.current) {
        const hasHorizontalScroll = containerRef.current.scrollWidth > containerRef.current.clientWidth;
        setHasScrollbar(hasHorizontalScroll);
        onScrollbarChange?.(hasHorizontalScroll);
      }
    };

    checkScrollbar();
    // Check on resize
    window.addEventListener('resize', checkScrollbar);
    // Use MutationObserver to detect when tabs change
    const observer = new MutationObserver(checkScrollbar);
    if (containerRef.current) {
      observer.observe(containerRef.current, { childList: true, subtree: true });
    }

    return () => {
      window.removeEventListener('resize', checkScrollbar);
      observer.disconnect();
    };
  }, [tabs, onScrollbarChange]);

  // Scroll to active tab when it changes
  useEffect(() => {
    if (activeTabRef.current && containerRef.current) {
      const container = containerRef.current;
      const activeTab = activeTabRef.current;
      
      const containerRect = container.getBoundingClientRect();
      const tabRect = activeTab.getBoundingClientRect();
      
      // Check if tab is outside visible area
      if (tabRect.left < containerRect.left) {
        // Tab is to the left, scroll it into view
        activeTab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
      } else if (tabRect.right > containerRect.right) {
        // Tab is to the right, scroll it into view
        activeTab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'end' });
      }
    }
  }, [activeTabId]);

  return (
    <div
      ref={containerRef}
      className={`flex items-stretch gap-0 px-1 overflow-hidden border-b border-white/[0.08] bg-[#0c0d10]`}
      style={{
        minWidth: "max-content",
        maxHeight: "100%",
      }}
    >
      {tabs.map((tab) => {
        const active = activeTabId === tab.id;
        return (
          <div
            key={tab.id}
            ref={active ? activeTabRef : null}
            role="tab"
            aria-selected={active}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onTabChange(tab.id);
              }
            }}
            className={`flex items-center gap-2 px-3 h-9 min-w-[150px] max-w-[220px] cursor-pointer
              border-r border-white/[0.06] transition-colors relative flex-shrink-0
              ${
                active
                  ? "bg-[#14161b] text-[#f1f3f5]"
                  : "bg-transparent text-[#98a0ae] hover:bg-white/[0.03] hover:text-[#d7dce3]"
              }`}
            onClick={() => onTabChange(tab.id)}
          >
            {active && (
              <span className="absolute inset-x-0 top-0 h-[2px] bg-[#e03e2d]" aria-hidden="true" />
            )}
            <span className="flex-1 truncate text-xs font-medium">{tab.title}</span>
            {tab.closeable && (
              <button
                type="button"
                aria-label={`Close ${tab.title}`}
                className="flex h-4 w-4 items-center justify-center rounded-[3px] text-[#98a0ae] transition-colors hover:bg-white/[0.08] hover:text-[#f1f3f5] flex-shrink-0"
                onClick={(e) => {
                  e.stopPropagation();
                  onTabClose(tab.id);
                }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

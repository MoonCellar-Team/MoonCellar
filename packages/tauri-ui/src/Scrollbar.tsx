import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";

export function Scrollbar({
  children,
  className = "",
  contentClassName = "",
  maxHeight,
  type = "default",
  scrollbarRight,
}: {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  maxHeight?: number | string;
  type?: "default" | "absolute";
  scrollbarRight?: number;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const thumbHeightRef = useRef(48);
  const dragStateRef = useRef<{ startY: number; startScrollTop: number } | null>(null);

  const [visible, setVisible] = useState(false);
  const [thumbHeight, setThumbHeight] = useState(48);
  const [dragging, setDragging] = useState(false);

  const syncThumbPosition = useCallback(() => {
    const content = contentRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!content || !track || !thumb) return;
    const maxScroll = content.scrollHeight - content.clientHeight;
    const trackHeight = track.offsetHeight;
    const maxOffset = Math.max(0, trackHeight - thumbHeightRef.current);
    const offset =
      maxScroll <= 0 ? 0 : Math.min(maxOffset, (content.scrollTop / maxScroll) * maxOffset);
    thumb.style.transform = `translateY(${offset}px)`;
  }, []);

  const measure = useCallback(() => {
    const content = contentRef.current;
    const track = trackRef.current;
    if (!content || !track) return;
    const { clientHeight, scrollHeight } = content;
    const overflows = scrollHeight > clientHeight + 1;
    setVisible(overflows);
    if (!overflows) return;
    const trackHeight = track.offsetHeight;
    if (trackHeight <= 0) return;
    const nextHeight = Math.max(
      24,
      Math.min(trackHeight, Math.round((clientHeight / scrollHeight) * trackHeight)),
    );
    thumbHeightRef.current = nextHeight;
    setThumbHeight(nextHeight);
    syncThumbPosition();
  }, [syncThumbPosition]);

  useLayoutEffect(() => {
    measure();
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [measure, visible, children, maxHeight]);

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const ro = new ResizeObserver(measure);
    ro.observe(content);
    if (content.firstElementChild) {
      ro.observe(content.firstElementChild);
    }
    if (trackRef.current) {
      ro.observe(trackRef.current);
    }
    const mo = new MutationObserver(measure);
    mo.observe(content, { childList: true, subtree: true, characterData: true });
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  useEffect(() => {
    if (!dragging) return;
    const onMouseMove = (e: MouseEvent) => {
      const drag = dragStateRef.current;
      const content = contentRef.current;
      const track = trackRef.current;
      if (!drag || !content || !track) return;
      e.preventDefault();
      const maxScroll = Math.max(0, content.scrollHeight - content.clientHeight);
      const maxOffset = Math.max(1, track.offsetHeight - thumbHeightRef.current);
      const deltaY = e.clientY - drag.startY;
      content.scrollTop = drag.startScrollTop + (deltaY / maxOffset) * maxScroll;
    };
    const onMouseUp = () => {
      dragStateRef.current = null;
      setDragging(false);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [dragging]);

  const handleTrackClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const content = contentRef.current;
    const track = trackRef.current;
    if (!content || !track) return;
    const rect = track.getBoundingClientRect();
    const clickY = e.clientY - rect.top - thumbHeightRef.current / 2;
    const maxOffset = Math.max(1, track.offsetHeight - thumbHeightRef.current);
    const ratio = Math.max(0, Math.min(1, clickY / maxOffset));
    content.scrollTo({
      top: ratio * (content.scrollHeight - content.clientHeight),
      behavior: "smooth",
    });
  };

  const handleThumbMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    const content = contentRef.current;
    if (!content) return;
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      startY: e.clientY,
      startScrollTop: content.scrollTop,
    };
    setDragging(true);
  };

  const contentStyle: CSSProperties | undefined =
    maxHeight !== undefined ? { maxHeight } : undefined;

  const railStyle: CSSProperties | undefined =
    type === "absolute" && scrollbarRight !== undefined ? { right: scrollbarRight } : undefined;

  return (
    <div
      className={`mc-scrollbar${type === "absolute" ? " mc-scrollbar--absolute" : ""}${
        visible ? "" : " mc-scrollbar--idle"
      }${className ? ` ${className}` : ""}`}
    >
      <div
        ref={contentRef}
        className={`mc-scrollbar__content${contentClassName ? ` ${contentClassName}` : ""}`}
        style={contentStyle}
        onScroll={syncThumbPosition}
      >
        {children}
      </div>
      <div
        className={`mc-scrollbar__rail${type === "absolute" ? " mc-scrollbar__rail--absolute" : ""}`}
        style={railStyle}
        aria-hidden="true"
      >
        <div
          ref={trackRef}
          className="mc-scrollbar__track"
          onClick={handleTrackClick}
          style={{ cursor: dragging ? "grabbing" : "pointer" }}
        />
        <div
          ref={thumbRef}
          className="mc-scrollbar__thumb"
          onMouseDown={handleThumbMouseDown}
          style={{
            height: `${thumbHeight}px`,
            cursor: dragging ? "grabbing" : "grab",
          }}
        />
      </div>
    </div>
  );
}

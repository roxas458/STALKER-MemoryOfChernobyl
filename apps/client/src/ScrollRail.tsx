import { useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react'

// Keep native wheel, touch and keyboard scrolling. Only the metal rail is custom.
export function ScrollRail({
  viewport,
  follow,
}: {
  viewport: RefObject<HTMLDivElement | null>
  follow?: unknown
}) {
  const thumb = useRef<HTMLDivElement>(null)
  const drag = useRef<number | null>(null)
  useLayoutEffect(() => {
    const pane = viewport.current!
    const grip = thumb.current!
    const rail = grip.parentElement!
    let pinned = follow !== undefined
    function sync() {
      const room = pane.scrollHeight - pane.clientHeight
      const fraction = Math.max(0.07, pane.clientHeight / (pane.scrollHeight || 1))
      grip.style.height = 100 * fraction + '%'
      grip.style.top = (room > 0 ? ((1 - fraction) * 100 * pane.scrollTop) / room : 0) + '%'
      rail.style.visibility = room > 0 ? '' : 'hidden'
      pinned = follow !== undefined && room - pane.scrollTop < 3
    }
    function resize() {
      if (pinned) pane.scrollTop = pane.scrollHeight
      sync()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(pane)
    if (pane.firstElementChild) observer.observe(pane.firstElementChild)
    pane.addEventListener('scroll', sync)
    resize()
    return () => {
      observer.disconnect()
      pane.removeEventListener('scroll', sync)
    }
  }, [viewport, follow])
  function step(direction: number) {
    viewport.current?.scrollBy({ top: direction * 60 })
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    const grip = thumb.current!
    const pane = viewport.current!
    const rect = grip.getBoundingClientRect()
    if (e.target !== grip) {
      pane.scrollBy({ top: (e.clientY < rect.top ? -0.8 : 0.8) * pane.clientHeight })
      return
    }
    drag.current = e.clientY - rect.top
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (drag.current === null || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const pane = viewport.current!
    const track = e.currentTarget.getBoundingClientRect()
    const length = track.height - thumb.current!.getBoundingClientRect().height
    if (length > 0)
      pane.scrollTop =
        ((e.clientY - track.top - drag.current) / length) * (pane.scrollHeight - pane.clientHeight)
  }
  return (
    <div className="scroll-rail" onWheel={(e) => viewport.current?.scrollBy({ top: e.deltaY })}>
      <button type="button" aria-label="Прокрутить вверх" tabIndex={-1} onClick={() => step(-1)} />
      <div
        onPointerDown={start}
        onPointerMove={move}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      >
        <div ref={thumb} />
      </div>
      <button type="button" aria-label="Прокрутить вниз" tabIndex={-1} onClick={() => step(1)} />
    </div>
  )
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const getTabIndex = (tabOrder, key) => tabOrder.findIndex((tab) => (
    typeof tab === 'string' ? tab === key : tab.id === key
));

const HorizontalTabPanel = ({ activeKey, tabOrder, as: Element = 'div', className = '', children }) => {
    const previousKey = useRef(activeKey);
    const activeSlotRef = useRef(0);
    const transitionId = useRef(0);
    const transitionTimer = useRef(null);
    const [activeSlot, setActiveSlot] = useState(0);
    const [panels, setPanels] = useState(() => [{ key: activeKey, children }, null]);
    const [transition, setTransition] = useState(null);

    useLayoutEffect(() => {
        if (previousKey.current === activeKey) return;

        const previousIndex = getTabIndex(tabOrder, previousKey.current);
        const nextIndex = getTabIndex(tabOrder, activeKey);
        const direction = previousIndex >= 0 && nextIndex < previousIndex ? 'left' : 'right';
        const fromSlot = activeSlotRef.current;
        const toSlot = 1 - fromSlot;
        const currentTransitionId = ++transitionId.current;
        if (transitionTimer.current) window.clearTimeout(transitionTimer.current);

        setPanels((current) => current.map((panel, index) => (
            index === toSlot ? { key: activeKey, children } : panel
        )));
        setTransition({ fromSlot, toSlot, direction });
        activeSlotRef.current = toSlot;
        setActiveSlot(toSlot);
        previousKey.current = activeKey;

        const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 360;
        transitionTimer.current = window.setTimeout(() => {
            if (transitionId.current !== currentTransitionId) return;
            setPanels((current) => current.map((panel, index) => (
                index === fromSlot ? null : panel
            )));
            setTransition(null);
            transitionTimer.current = null;
        }, duration);
    }, [activeKey, children, tabOrder]);

    useEffect(() => () => {
        if (transitionTimer.current) window.clearTimeout(transitionTimer.current);
    }, []);

    return (
        <Element className={`horizontal-tab-panel-viewport ${className}`.trim()}>
            {panels.map((panel, index) => {
                if (!panel) return null;
                const isOutgoing = transition?.fromSlot === index;
                const isIncoming = transition?.toSlot === index;
                const directionClass = isOutgoing
                    ? `tab-slide-exit-to-${transition.direction === 'right' ? 'left' : 'right'}`
                    : isIncoming
                        ? `tab-slide-enter-from-${transition.direction}`
                        : '';
                const panelClass = isOutgoing
                    ? 'horizontal-tab-panel__page--outgoing'
                    : isIncoming
                        ? 'horizontal-tab-panel__page--incoming'
                        : 'horizontal-tab-panel__page--active';
                const panelChildren = index === activeSlot && panel.key === activeKey
                    ? children
                    : panel.children;

                return (
                    <div key={index} className={`horizontal-tab-panel__page ${panelClass} ${directionClass}`}>
                        {panelChildren}
                    </div>
                );
            })}
        </Element>
    );
};

export default HorizontalTabPanel;

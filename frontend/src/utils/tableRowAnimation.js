export const animateTableRows = (body, direction) => {
    const className = `table-data-slide-${direction}`;
    const oppositeClassName = direction === 'from-right'
        ? 'table-data-slide-from-left'
        : 'table-data-slide-from-right';
    const animationId = String(Number(body.dataset.pageAnimationId || 0) + 1);
    body.dataset.pageAnimationId = animationId;
    body.classList.remove(className, oppositeClassName);
    void body.offsetWidth;
    body.classList.add(className);

    const cleanup = () => {
        if (body.dataset.pageAnimationId === animationId) body.classList.remove(className);
        body.removeEventListener('animationend', cleanup);
        body.removeEventListener('animationcancel', cleanup);
    };
    body.addEventListener('animationend', cleanup);
    body.addEventListener('animationcancel', cleanup);
};

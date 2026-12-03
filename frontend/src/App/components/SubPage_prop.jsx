import React from 'react';

const SubPage_prop = ({ Style, Text }) => {
    return (
        <>
            <div className={`${Style} ${"px-5 py-2 rounded-tl-xl rounded-tr-xl centering cursor-pointer"}`}>{Text}</div>
        </>
    );
};

export default SubPage_prop;
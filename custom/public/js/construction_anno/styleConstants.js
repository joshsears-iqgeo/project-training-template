import myw from 'myWorld-client';

/**
 * Same padding on desktop and touchscreen
 * @type {Object} - other code might clone this and add elements to it.
 */
export const styleConst = { padding: '16px 16px 16px 16px', width: '100%' };

/**
 * Space between items in the same row - not the same as offset
 * Same on desktop and touchscreen
 * @type {[number, number]}
 */
export const rowGutter = [12, 16];

const wholeSpan = 24;
const halfSpan = wholeSpan / 2;
const onThirdSpan = 8;
const twoThirdSpan = onThirdSpan * 2;

export const rightButtonSpan = myw.isTouchDevice ? 3 : 2;

export const leftColumnSpan = myw.isTouchDevice ? halfSpan : twoThirdSpan - rightButtonSpan;

export const angleAndLengthInputSpan = myw.isTouchDevice ? 7 : onThirdSpan;
export const rightButtonOffset = myw.isTouchDevice ? 2 : 3;

// give enough space for field error message
export const linearRowRightButtonSpan = 24 - leftColumnSpan;

export const pointRowRightmostButtonOffset = myw.isTouchDevice ? 1 : 1;

// Staking modal top row is special
export const stakingModalColumnSpan = myw.isTouchDevice ? leftColumnSpan + 4 : twoThirdSpan + 3;
export const radioButtonWidth = myw.isTouchDevice ? ['129px', '120px'] : ['133.5px', '133.5px'];
export const stakingModalRightButtonSpan = myw.isTouchDevice ? 4 : 2;
export const stakingModalRightButtonSpacingOffset = myw.isTouchDevice ? 0 : 1;
export const stakingModalRightButtonadditionalPadding = myw.isTouchDevice ? -5 : 16;

export const secondRowMarginTop = '16px';

/**
 * @type {{top: import('csstype').Property.Top<string>, position: import('csstype').Property.Position}}
 * we align the elements of each row to the top, however, because of the label, we have to push it down by 28px (same on tablet + desktop)
 * we cannot align centre or bottom because when the field error message appears, it messes up the alignment.
 */
export const stakingModalRightButtonStyling = { position: 'relative', top: '28px' };

/**
 * @type {import("antd/es/config-provider/SizeContext").SizeType}
 */
export const selectAndButtonSizes = myw.isTouchDevice ? 'large' : 'middle';

export const fontSize = myw.isTouchDevice ? '16px' : '14px';
export const mapTextFont = `${fontSize} sans-serif`;

export const assetTypeSymbolStyle = { fontSize, marginLeft: '5px' };

/**
 * Different devices + browsers have different scrollbar widths. Very annoying!
 * E.g. On linux firefox this gives 0, on macos any browser -> 15px.
 * <!-- ENH: Would be good to cache this value to stop us potentially creating lots of elements for no reason. -->
 */
export function determineScrollbarWidth() {
    const scrollDiv = document.createElement('div');
    scrollDiv.style.width = '100px';
    scrollDiv.style.height = '100px';
    scrollDiv.style.overflow = 'scroll';
    scrollDiv.style.position = 'absolute';
    scrollDiv.style.top = '-9999px';

    document.body.appendChild(scrollDiv);

    const scrollbarWidth = scrollDiv.offsetWidth - scrollDiv.clientWidth;
    document.body.removeChild(scrollDiv);
    return scrollbarWidth;
}

export const asteriskColor = 'rgb(228, 68, 61)';

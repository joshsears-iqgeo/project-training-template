// re-use canvas object for better performance
const canvas = document.createElement('canvas');
const context = canvas.getContext('2d');

/**
 * From: https://stackoverflow.com/a/21015393
 * Uses canvas.measureText to compute and return the width of the given text of given font in pixels.
 * We could also get height from this, but it might also by utterly useless to do so as we render with font outline and split into multiple lines.
 * @param {string} text The text to be rendered.
 * @param {string} font The css font descriptor that text is to be rendered with (e.g. "bold 14px verdana"). See getCanvasFont for helper
 * @private
 * @see https://stackoverflow.com/questions/118241/calculate-text-width-with-javascript/21015393#21015393
 */
export function getTextWidthInPixels(text, font) {
    context.font = font;
    const metrics = context.measureText(text);
    return metrics.width;
}

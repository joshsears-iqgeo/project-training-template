import { AutoPositionedBoundingBox } from './autoPositionedBoundingBox';

/**
 * @typedef {object} TextEntry
 * @property {string} text
 * @property {string} fillColor
 * @property {import('../../compatibleUnits/antdLikeSVGTag').AntdLikeSVGTag} tag
 */

/**
 * @typedef {object} TextEntryTitle
 * @property {string} text
 * @property {import('../../compatibleUnits/antdLikeSVGTag').AntdLikeSVGTag} [tag]
 */

/**
 * @typedef {object} LabelParam
 * @property {TextEntryTitle} title
 * @property {number} anchorX
 * @property {number} anchorY
 * @property {number} anchorRadiusPixels
 * @property {number} originalGeometryX
 * @property {number} originalGeometryY
 * @property {string} workPointId
 * @property {Array<TextEntry>} textEntries each line of text can be a different color
 */

export class AutoPositionedLabel {
    /**
     * @param {Object} options
     * @param {number} options.x in 0-100 space
     * @param {number} options.y in 0-100 space
     * @param {number} options.padding padding in 0-100 space
     * @param {number} options.labelHeightPx in px space
     * @param {number} options.labelWidthPx in px space
     * @param {number} options.canvasRelativeHeight
     * @param {number} options.canvasRelativewidth
     * @param {LabelParam} options.originalFeature Here to make the calls after automatic positioning easier, not actually used to calculate width/ height attributes.
     * @param {boolean} options.shouldRenderTitle Here to make the calls after automatic positioning easier
     * */
    constructor(options) {
        /**
         * @private
         * @type {number}
         */
        this._x = options.x;
        /**
         * @private
         * @type {number}
         */
        this._y = options.y;
        /**
         * @type {number}
         */
        this.labelHeightPx = options.labelHeightPx;
        /**
         * @type {number}
         */
        this.labelWidthPx = options.labelWidthPx;
        /**
         * @public
         * @type {number}
         */
        this.canvasRelativeHeight = options.canvasRelativeHeight;
        /**
         * @public
         * @type {number}
         */
        this.canvasRelativewidth = options.canvasRelativewidth;
        /**
         * @type {LabelParam}
         */
        this.originalFeature = options.originalFeature;

        /**
         * @private
         * @type {number}
         */
        this.padding = options.padding;

        /**
         * @public
         * @readonly
         * @type {boolean}
         */
        this.shouldRenderTitle = options.shouldRenderTitle;
    }

    get maxX() {
        return this._x + this.canvasRelativewidth;
    }

    get maxY() {
        return this._y + this.canvasRelativeHeight;
    }

    get x() {
        return this._x;
    }

    get y() {
        return this._y;
    }

    /**
     * @param {number} newX
     */
    set x(newX) {
        // this.polygon = translateGeometry(this.polygon, newX - this._x, 0);
        this._x = newX;
    }

    /**
     * @param {number} newY
     */
    set y(newY) {
        // this.polygon = translateGeometry(this.polygon, 0, newY - this._y);
        this._y = newY;
    }
    /**
     *
     * @type {AutoPositionedBoundingBox}
     */
    get paddedBoundingBox() {
        return new AutoPositionedBoundingBox(
            this._x - this.padding,
            this._y - this.padding,
            this._x + this.canvasRelativewidth + this.padding,
            this._y + this.canvasRelativeHeight + this.padding
        );
    }

    /**
     *
     * @type {AutoPositionedBoundingBox}
     */
    get originalBoundingBox() {
        return new AutoPositionedBoundingBox(
            this._x,
            this._y,
            this._x + this.canvasRelativewidth,
            this._y + this.canvasRelativeHeight
        );
    }
}

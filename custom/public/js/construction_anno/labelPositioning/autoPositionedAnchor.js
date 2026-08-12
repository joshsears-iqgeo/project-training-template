import { AutoPositionedBoundingBox } from './autoPositionedBoundingBox';

export class AutoPositionedAnchor {
    /**
     * @public
     * @param {number} x
     * @param {number} y
     * @param {number} height
     * @param {number} width
     */
    constructor(x, y, height, width) {
        /**
         * @readonly
         * @public
         * @type {number}
         */
        this.x = x;
        /**
         * @readonly
         * @public
         * @type {number}
         */
        this.y = y;
        /**
         * @readonly
         * @public
         * @type {number}
         */
        this.radiusHeight = height;

        /**
         * @readonly
         * @public
         * @type {number}
         */
        this.radiusWidth = width;

        /**
         * Unlike labels, this is fixed.
         * @private
         * @readonly
         */
        this._boundingBox = new AutoPositionedBoundingBox(
            this.x - this.radiusWidth,
            this.y - this.radiusHeight,
            this.x + this.radiusWidth,
            this.y + this.radiusHeight
        );
    }

    /**
     * @type {AutoPositionedBoundingBox}
     */
    get boundingBox() {
        return this._boundingBox;
    }
}

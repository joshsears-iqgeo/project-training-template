const jsts = require('jsts');

/**
 * Internal to this file only
 * @typedef {object} vertex2d
 * @property {number} x
 * @property {number} y
 */

/**
 * ENH: some of the logic in this class could be replaced by jsts. Don't do it with turf unless you transform to geographic coordinates.
 */
export class AutoPositionedBoundingBox {
    /**
     *
     * @returns {jsts.geom.Polygon}
     */
    toJSTSPolygon() {
        const coordinateSequence = [
            new jsts.geom.Coordinate(this.minX, this.minY),
            new jsts.geom.Coordinate(this.maxX, this.minY),
            new jsts.geom.Coordinate(this.maxX, this.maxY),
            new jsts.geom.Coordinate(this.minX, this.maxY),
            new jsts.geom.Coordinate(this.minX, this.minY)
        ];
        const factory = new jsts.geom.GeometryFactory();
        return factory.createPolygon(coordinateSequence);
    }

    /**
     *
     * @param {AutoPositionedBoundingBox} otherBoundingBox
     * @returns
     */
    overlappingAreaPercentage(otherBoundingBox) {
        if (this.overlaps(otherBoundingBox) === false) {
            return 0;
        }
        // Calculate the overlapping region's bounds
        const overlapMinX = Math.max(this.minX, otherBoundingBox.minX);
        const overlapMinY = Math.max(this.minY, otherBoundingBox.minY);
        const overlapMaxX = Math.min(this.maxX, otherBoundingBox.maxX);
        const overlapMaxY = Math.min(this.maxY, otherBoundingBox.maxY);

        // Calculate the overlapping area
        const overlapWidth = overlapMaxX - overlapMinX;
        const overlapHeight = overlapMaxY - overlapMinY;
        const overlapArea = overlapWidth * overlapHeight;

        // Return the overlap percentage
        return overlapArea;
    }
    /**
     * Checks if this bounding box overlaps with another bounding box.
     * @param {AutoPositionedBoundingBox} otherBoundingBox - The other bounding box to check for overlap.
     * @returns {boolean} - True if the bounding boxes overlap, false otherwise.
     */
    overlaps(otherBoundingBox) {
        return (
            this.minX < otherBoundingBox.maxX &&
            this.maxX > otherBoundingBox.minX &&
            this.minY < otherBoundingBox.maxY &&
            this.maxY > otherBoundingBox.minY
        );
    }

    /**
     * ENH: replace with Math.pow
     * @private
     * @param {number} x
     * @returns
     */
    sqr(x) {
        return x * x;
    }
    /**
     * @private
     * @param {vertex2d} v
     * @param {vertex2d} w
     * @returns
     */
    squaredDistance(v, w) {
        return this.sqr(v.x - w.x) + this.sqr(v.y - w.y);
    }
    /**
     * @private
     * @param {vertex2d} p
     * @param {vertex2d} v
     * @param {vertex2d} w
     * @returns {number}
     */
    distToSegmentSquared(p, v, w) {
        var l2 = this.squaredDistance(v, w);
        if (l2 === 0) return this.squaredDistance(p, v);
        var t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
        t = Math.max(0, Math.min(1, t));
        return this.squaredDistance(p, { x: v.x + t * (w.x - v.x), y: v.y + t * (w.y - v.y) });
    }
    /**
     * Adapted from https://stackoverflow.com/a/1501725
     * @private
     * @param {vertex2d} point
     * @param {vertex2d} segmentStart
     * @param {vertex2d} segmentEnd
     * @returns
     */
    distToSegment(point, segmentStart, segmentEnd) {
        return Math.sqrt(this.distToSegmentSquared(point, segmentStart, segmentEnd));
    }

    /**
     * Most algorithms out there assume that you want the closest VERTEX
     * but here we want to treat the geometry as continuous.
     * ENH: JSTS has this, but you have to do it by breaking the bbox down into its edge lines (left, bottom etc)
     * @example
     * const bbox = new BoundingBox(0, 0, 10, 10);
     * const myPoint = {x:-1, y:-1};
     * console.log(bbox.getClosestPointOnSurface(myPoint)); // {x: 0, y: 0} - the bottom left coordinate
     * console.log(bbox.getClosestPointOnSurface({x:5, y:-1}));// {x: 5, y: 0} - a point halfway along the bottom side
     * @public
     * @param {vertex2d} point
     * @returns {vertex2d}
     */
    getClosestPointOnSurface(point) {
        const distances = [
            {
                distance: Math.sqrt(this.squaredDistance(point, this.bottomLeft)),
                point: this.bottomLeft
            },
            {
                distance: Math.sqrt(this.squaredDistance(point, this.bottomRight)),
                point: this.bottomRight
            },
            { distance: Math.sqrt(this.squaredDistance(point, this.topLeft)), point: this.topLeft },
            {
                distance: Math.sqrt(this.squaredDistance(point, this.topRight)),
                point: this.topRight
            },
            {
                distance: this.distToSegment(point, this.bottomLeft, this.bottomRight),
                point: { x: point.x, y: this.minY }
            },
            {
                distance: this.distToSegment(point, this.bottomRight, this.topRight),
                point: { x: this.maxX, y: point.y }
            },
            {
                distance: this.distToSegment(point, this.topLeft, this.topRight),
                point: { x: point.x, y: this.maxY }
            },
            {
                distance: this.distToSegment(point, this.topLeft, this.bottomLeft),
                point: { x: this.minX, y: point.y }
            }
        ];
        const closest = distances.reduce((prev, curr) =>
            curr.distance < prev.distance ? curr : prev
        );

        return closest.point;
    }

    /**
     * Checks if a given point is inside or on the boundary of the bounding box.
     * @param {vertex2d} point
     * @returns {boolean}
     */
    contains(point) {
        return (
            point.x >= this.minX &&
            point.x <= this.maxX &&
            point.y >= this.minY &&
            point.y <= this.maxY
        );
    }

    get xmax() {
        return this.maxX;
    }
    get xmin() {
        return this.minX;
    }
    get ymax() {
        return this.maxY;
    }
    get ymin() {
        return this.minY;
    }

    /**
     *
     * @param {number} minX
     * @param {number} minY
     * @param {number} maxX
     * @param {number} maxY
     */
    constructor(minX, minY, maxX, maxY) {
        /**
         * @readonly
         */
        this.minX = minX;
        /**
         * @readonly
         */
        this.minY = minY;
        /**
         * @readonly
         */
        this.maxX = maxX;
        /**
         * @readonly
         */
        this.maxY = maxY;
        /**
         * @type {vertex2d}
         * @readonly
         */
        this.bottomLeft = { x: this.minX, y: this.minY };
        /**
         * @type {vertex2d}
         * @readonly
         */
        this.bottomRight = { x: this.maxX, y: this.minY };
        /**
         * @type {vertex2d}
         * @readonly
         */
        this.topRight = { x: this.maxX, y: this.maxY };
        /**
         * @type {vertex2d}
         * @readonly
         */
        this.topLeft = { x: this.minX, y: this.maxY };
    }
}

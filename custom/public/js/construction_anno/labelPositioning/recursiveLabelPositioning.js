import { AutoPositionedBoundingBox } from './autoPositionedBoundingBox';

function getFreeSpaces(w, h, boundary, holes, spaces) {
    if (w > boundary.xmax - boundary.xmin || h > boundary.ymax - boundary.ymin) {
        return;
    }
    if (holes.length === 0) {
        spaces.push(boundary);
        return;
    }
    const hole = holes.pop();
    if (
        hole.xmax <= boundary.xmin ||
        hole.xmin >= boundary.xmax ||
        hole.ymax <= boundary.ymin ||
        hole.ymin >= boundary.ymax
    ) {
        return getFreeSpaces(w, h, boundary, [...holes], spaces);
    }
    // Right
    if (hole.xmax < boundary.xmax) {
        const newBoundary = {
            xmin: hole.xmax,
            xmax: boundary.xmax,
            ymin: boundary.ymin,
            ymax: boundary.ymax
        };
        getFreeSpaces(w, h, newBoundary, [...holes], spaces);
    }
    // Below
    if (hole.ymax < boundary.ymax) {
        const newBoundary = {
            xmin: boundary.xmin,
            xmax: boundary.xmax,
            ymin: hole.ymax,
            ymax: boundary.ymax
        };
        getFreeSpaces(w, h, newBoundary, [...holes], spaces);
    }
    // Above
    if (hole.ymin > boundary.ymin) {
        const newBoundary = {
            xmin: boundary.xmin,
            xmax: boundary.xmax,
            ymin: boundary.ymin,
            ymax: hole.ymin
        };
        getFreeSpaces(w, h, newBoundary, [...holes], spaces);
    }
    // Left
    if (hole.xmin > boundary.xmin) {
        const newBoundary = {
            xmin: boundary.xmin,
            xmax: hole.xmin,
            ymin: boundary.ymin,
            ymax: boundary.ymax
        };
        getFreeSpaces(w, h, newBoundary, [...holes], spaces);
    }
}
function getClosestFreeSpace(x, y, w, h, boundary, holes) {
    const spaces = [];
    getFreeSpaces(w, h, boundary, holes, spaces);
    if (spaces.length === 0) {
        return;
    }
    let closestSpace;
    let minDis = Infinity;
    spaces.forEach(space => {
        let posX = x;
        let spaceX = x;
        if (x < space.xmin) {
            posX = space.xmin;
            spaceX = space.xmin;
        } else if (x > space.xmax - w) {
            posX = space.xmax - w;
        }
        if (x > space.xmax) {
            spaceX = space.xmax;
        }
        let posY = y;
        let spaceY = y;
        if (y < space.ymin) {
            posY = space.ymin;
            spaceY = space.ymin;
        } else if (y > space.ymax - h) {
            posY = space.ymax - h;
        }
        if (y > space.ymax) {
            spaceY = space.ymax;
        }
        const dx = Math.abs(spaceX - x);
        const dy = Math.abs(spaceY - y);
        const dis = Math.sqrt(dx * dx + dy * dy);
        if (dis < minDis) {
            minDis = dis;
            closestSpace = {
                xmin: posX,
                ymin: posY,
                xmax: posX + w,
                ymax: posY + h
            };
        }
    });
    return closestSpace;
}

/**
 * This assumes projected coordinate system.
 * This does its transformations on labels IN PLACE.
 * @param {Array<import('./autoPositionedLabel').AutoPositionedLabel>} labels
 * @param {Array<import('./autoPositionedAnchor').AutoPositionedAnchor>} anchors
 * @param {boolean} [debugMode=false]
 */
export function recursiveLabelPositioning(labels, anchors, debugMode) {
    const boundary = new AutoPositionedBoundingBox(1, 1, 99, 99);

    const toPush = [];

    const debugData = [];

    labels.forEach(label => {
        const holes = [...anchors.map(d => d.boundingBox), ...toPush];
        const originalHoles = [...holes];
        const result = getClosestFreeSpace(
            label.x,
            label.y,
            label.canvasRelativewidth,
            label.canvasRelativeHeight,
            boundary,
            holes
        );

        if (result === undefined) {
            console.error('Cannot find good space');
        } else {
            label.x = result.xmin;
            label.y = result.ymin;
        }

        // If debugMode is true, collect debug information
        if (debugMode === true) {
            // Collect spaces for debugging
            const spaces = [];
            getFreeSpaces(
                label.canvasRelativewidth,
                label.canvasRelativeHeight,
                boundary,
                [...originalHoles],
                spaces
            );

            debugData.push({
                label: label.originalFeature.workPointId, // Assuming labels have an `id` property
                paddedLabelBounds: {
                    xmin: label.paddedBoundingBox.xmin,
                    ymin: label.paddedBoundingBox.ymin,
                    xmax: label.paddedBoundingBox.xmax,
                    ymax: label.paddedBoundingBox.ymax
                },
                labelBounds: {
                    xmin: label.x,
                    ymin: label.y,
                    xmax: label.maxX,
                    ymax: label.maxY
                },
                holes: originalHoles.map((hole, index) => ({
                    id: index + 1,
                    xmin: hole.xmin,
                    ymin: hole.ymin,
                    xmax: hole.xmax,
                    ymax: hole.ymax
                })),
                spaces: spaces.map((space, index) => ({
                    id: index + 1,
                    ...space
                }))
            });
        }

        toPush.push(label.paddedBoundingBox);
    });

    if (debugMode === true) {
        console.log(JSON.stringify(debugData));
    }
}

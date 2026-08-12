import { config } from 'myWorld-client';
import { Icon, Style } from 'ol/style';
import Text from 'ol/style/Text.js';
import Fill from 'ol/style/Fill.js';
import Stroke from 'ol/style/Stroke';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import { Feature } from 'ol';
import { fromLonLat } from 'ol/proj';
import { LineString, Point } from 'ol/geom';
import { AutoPositionedLabel } from './labelPositioning/autoPositionedLabel';
import { AutoPositionedBoundingBox } from './labelPositioning/autoPositionedBoundingBox';
import { AutoPositionedAnchor } from './labelPositioning/autoPositionedAnchor';
import { recursiveLabelPositioning } from './labelPositioning/recursiveLabelPositioning';

import { getTextWidthInPixels } from './getTextWidthPixels';
import * as d3 from 'd3-selection';
import CircleStyle from 'ol/style/Circle';

/**
 * Internal to this file only
 * @typedef {object} configsettings
 * @property {boolean} enabled
 * @property {string} leaderLineHexColor
 * @property {number} leaderLineWidthPixels
 */

/**
 *
 */
export class DesignChangeWorkPointLabelLayer {
    /**
     * @param {import('ol').Map} map
     * @param {number} zIndexRelativeTo
     */
    constructor(map, zIndexRelativeTo) {
        /**
         * @private
         * @readonly
         * @type {boolean}
         */
        this.debugMode = false;

        /**
         
         * @readonly
         * @private
         */
        this.anchorWidthPaddingPixels = 5;

        /**
         * Hexagon height is bigger than its width
         * @readonly
         * @private
         */
        this.anchorHeightPaddingPixels = 10;

        /**
         * @private
         * @readonly
         */
        this.anchorSymbolPositioningOffsetPercentage = 0.5;

        /**
         * @readonly
         * @private
         */
        this.zIndexRelativeTo = zIndexRelativeTo;
        /**
         * I thought Number.EPSILON would be enough, but * 10_000 seems to be the smallest possible value allowed.
         * @readonly
         * @private
         */
        this.zIndexStepSize = Number.EPSILON * 10000;

        /**
         * @readonly
         * @private
         * @type {configsettings}
         */
        this.settings = config['custom.construction_anno'];

        /**
         * @type {Array<import('./labelPositioning/autoPositionedLabel').LabelParam>}
         */
        this.labels = [];

        /**
         * @type {Array<{feature: Feature<Point>, labelEntries: {text:Array<string>, color:string} }>}
         */
        this.labelEntries = [];
        /**
         * @private
         * @readonly
         */
        this.map = map;

        /**
         * re-use canvas object for better performance
         * ENH: is it ok to rely on `document` here when test context might not have it?
         * @readonly
         * @private
         */
        this.textMeasuringCanvas = document.createElement('canvas');

        /**
         * @private
         */
        this.leaderLineSource = new VectorSource();
        /**
         * @private
         */
        this.leaderLineLayer = new VectorLayer({
            zIndex: zIndexRelativeTo - this.zIndexStepSize,
            source: this.leaderLineSource,
            style: new Style({
                stroke: new Stroke({
                    color: this.settings.leaderLineHexColor,
                    width: this.settings.leaderLineWidthPixels
                })
            })
        });

        map.addLayer(this.leaderLineLayer);

        /**
         * @private
         * @readonly
         */
        this.svgSource = new VectorSource();

        /**
         * @private
         * @readonly
         */
        this.svgLayer = new VectorLayer({
            properties: { name: this.shieldLayerName },
            source: this.svgSource,
            zIndex: zIndexRelativeTo + this.zIndexStepSize,
            renderBuffer: 400
        });

        map.addLayer(this.svgLayer);

        if (this.settings.enabled === true) {
            // map moveend is a special event, it captures zooming and panning as the same event.
            this.map.on('moveend', () => {
                if (this.svgLayer.getVisible() === false) {
                    return;
                }
                this.render();
            });
        }
        /**
         * @private
         */
        this.renderTitles = true;
    }

    /**
     * @public
     * @returns {void}
     */
    clear() {
        this.leaderLineSource.clear();
        this.svgSource.clear();
        this.labels = [];
    }

    /**
     * @public
     * @param {import('./labelPositioning/autoPositionedLabel').LabelParam} label
     */
    addAnnotation(label) {
        this.labels.push(label);
    }

    /**
     * @public
     */
    render() {
        if (this.settings.enabled !== true) {
            return;
        }
        this.leaderLineSource.clear();
        this.svgSource.clear();

        const [extentMinX, extentMinY, extentMaxX, extentMaxY] = this.map
            .getView()
            .calculateExtent();
        // ENH: don't rely on basemap being EPSG:4326. However, plenty of other places in the code do so, so might be better to do all in one hit.
        // Bad to do math in EPSG:3857, but this is for stylistic positioning ONLY.
        const [projectedMinX, projectedMinY] = fromLonLat([extentMinX, extentMinY]);
        const [projectedMaxX, projectedMaxY] = fromLonLat([extentMaxX, extentMaxY]);
        const viewExtentBBox = new AutoPositionedBoundingBox(
            projectedMinX,
            projectedMinY,
            projectedMaxX,
            projectedMaxY
        );
        const mapCanvas = this.map.getTargetElement().querySelectorAll('canvas')[0];
        if (mapCanvas === undefined) {
            return;
        }

        const dpr = window.devicePixelRatio || 1; // On macbooks this is 2, everything else is 1. Bear in mind the user can move the window between monitors without refreshing.
        const mapCanvasHeight = mapCanvas.height / dpr;
        const mapCanvasWidth = mapCanvas.width / dpr;

        const onePixelInMetres = this.map.getView().getResolution();
        /**
         * @type {Array<import('./labelPositioning/autoPositionedAnchor').AutoPositionedAnchor>}
         */
        const anchors = [];
        /**
         * @type {Array<AutoPositionedLabel>}
         */
        const autoPositionedLabels = [];

        // Use set to reduce anchors to only unique locations
        const anchorPositions  = new Set();

        // Check zoom level of labels
        const zoomLevel = this.map.getZoom();
        
        this.labels
            // if there are no text entries or title, will cause an error.
            .filter(d => d.textEntries.length !== 0 || d.title !== undefined)
            .filter(d => viewExtentBBox.contains({ x: d.anchorX, y: d.anchorY }))
            .filter(d => (d.minZoom || zoomLevel) <= zoomLevel && (d.maxZoom || zoomLevel) >= zoomLevel) 
            .forEach(label => {
                let shouldRenderTitle = this.renderTitles;
                if (label.textEntries.length === 0) {
                    shouldRenderTitle = true;
                }

                const fontInfo = this.fontSizing(label.featureType);
                const scaledX = this.toPercentageScale(projectedMinX, projectedMaxX, label.anchorX);
                const scaledY = this.toPercentageScale(projectedMinY, projectedMaxY, label.anchorY);
                const { width, height } = calculateSVGDimensions(
                    label.textEntries,
                    fontInfo,
                    shouldRenderTitle === true ? label.title : undefined
                );

                const anchorCheck = `${scaledX},${scaledY}`;
                if (!anchorPositions.has(anchorCheck)) {
                    anchorPositions.add(anchorCheck);
                    anchors.push(
                        new AutoPositionedAnchor(
                            scaledX,
                            scaledY + this.anchorSymbolPositioningOffsetPercentage,
                            this.toPercentageScale(
                                0,
                                mapCanvasHeight,
                                this.anchorHeightPaddingPixels + label.anchorRadiusPixels
                            ),
                            this.toPercentageScale(
                                0,
                                mapCanvasWidth,
                                this.anchorWidthPaddingPixels + label.anchorRadiusPixels
                            )
                        )
                    );                    
                };

                autoPositionedLabels.push(
                    new AutoPositionedLabel({
                        x: scaledX,
                        y: scaledY,
                        labelHeightPx: height, // todo: is this still needed? Could calculate from canvasRelativeHeight
                        labelWidthPx: width, // todo: is this still needed? Could calculate from canvasRelativewidth
                        originalFeature: label,
                        canvasRelativeHeight: (height / mapCanvasHeight) * 100,
                        canvasRelativewidth: (width / mapCanvasWidth) * 100,
                        padding: 0.5,
                        shouldRenderTitle
                    })
                );
            });
        /**
         * @type {Array<Feature<LineString>>}
         */
        const leaderLineFeatures = [];
        /**
         * @type {Array<Feature<Point>>}
         */
        const transformedLabelFeatures = [];

        recursiveLabelPositioning(autoPositionedLabels, anchors, this.debugMode);

        autoPositionedLabels.forEach(saLabel => {
            const originalFeature = saLabel.originalFeature;

            saLabel.x = this.fromPercentageScale(projectedMinX, projectedMaxX, saLabel.x);
            saLabel.y = this.fromPercentageScale(projectedMinY, projectedMaxY, saLabel.y);

            const fontInfo = this.fontSizing(originalFeature.featureType);

            const svgText = buildSVGTextLabelSymbol(
                originalFeature.textEntries,
                fontInfo,
                saLabel.shouldRenderTitle ? originalFeature.title : undefined,
                originalFeature.titleColor
            );

            const p = new Point([saLabel.x, saLabel.y]);
            const labelTextEntryFeature = new Feature(p);

            labelTextEntryFeature.setProperties({
                layer: 'work_point_labels',
                selectUrn: originalFeature.selectUrn
            });

            labelTextEntryFeature.setStyle(
                new Style({
                    image: new Icon({
                        anchor: [0, 1],
                        src: 'data:image/svg+xml,' + encodeURIComponent(svgText)
                    })
                })
            );

            transformedLabelFeatures.push(labelTextEntryFeature);
            // this is an "anti buffer" to account for the rounded edges of the textbox when drawing leader lines.
            const textBbox = new AutoPositionedBoundingBox(
                saLabel.x + 5 * onePixelInMetres,
                saLabel.y + 5 * onePixelInMetres,
                saLabel.x + saLabel.labelWidthPx * onePixelInMetres - 5 * onePixelInMetres,
                saLabel.y + saLabel.labelHeightPx * onePixelInMetres - 5 * onePixelInMetres
            );

            const closestPointOnLabelBbox = textBbox.getClosestPointOnSurface({
                x: originalFeature.originalGeometryX,
                y: originalFeature.originalGeometryY
            });

            leaderLineFeatures.push(
                new Feature(
                    new LineString([
                        [originalFeature.originalGeometryX, originalFeature.originalGeometryY],
                        [closestPointOnLabelBbox.x, closestPointOnLabelBbox.y]
                    ])
                )
            );
        });

        this.svgSource.addFeatures(transformedLabelFeatures);
        this.leaderLineSource.addFeatures(leaderLineFeatures);
    }

    /**
     * @public
     * @param {boolean} visible
     */
    setVisible(visible) {
        this.svgLayer.setVisible(visible);
        this.leaderLineLayer.setVisible(visible);
        if (visible === true) {
            this.render();
        }
    }

    /**
     * This will be ignored if an annotation has a title, but no textEntries, i.e. it must display the title.
     * @public
     * @param {boolean} value
     */
    toggleTitlesVisible(value) {
        this.renderTitles = value;
        if (this.svgLayer.getVisible() === true) {
            this.render();
        }
    }

    /**
     * @private
     * Calculates the percentage scale of a number between two bounds.
     * @param {number} min - The lower bound.
     * @param {number} max - The upper bound.
     * @param {number} value - The number to calculate the percentage for.
     * @returns {number} - The percentage scale (0 to 100).
     */
    toPercentageScale(min, max, value) {
        return ((value - min) / (max - min)) * 100;
    }

    /**
     * @private
     * @param {number} min
     * @param {number} max
     * @param {number} percent - The percentage scale (0 to 1).
     * @returns
     */
    fromPercentageScale(min, max, percent) {
        return (max - min) * (percent / 100) + min;
    }

    fontSizing(featureType) {
        const screenKey = 'nonTouchScreen'; //myw.isTouchDevice ? 'touchScreen' : 'nonTouchScreen';

        const defaultStyles = this.settings.labelStyle['default'];
        const styles = this.settings.labelStyle[featureType] || defaultStyles;

        const bodyStyles = styles.body[screenKey];
        const bodyFontSizePixels = bodyStyles['fontSizePixels'];
        const bodyFamily = bodyStyles['fontFamily'];
        const bodyFont = `${bodyFontSizePixels}px ${bodyFamily}`;
        const bodyWeight = bodyStyles['fontWeight'] || 'normal';

        const titleStyles = styles.title[screenKey];
        const titleFontSizePixels = titleStyles['fontSizePixels'];
        const titleFamily = titleStyles['fontFamily'];
        const titleFont = `${titleFontSizePixels}px ${titleFamily}`;
        const titleWeight = titleStyles['fontWeight'] || 'normal';

        return {
            titleFont,
            titleFontSizePixels,
            titleFamily,
            titleWeight,
            bodyFont,
            bodyFontSizePixels,
            bodyFamily,
            bodyWeight
        };
    }
}

/**
 * @param {Array<import('./labelPositioning/autoPositionedLabel').TextEntry>} newTextEntries
 * @param {number} fontSizePixels
 * @param {import('./labelPositioning/autoPositionedLabel').TextEntryTitle} [title]
 */
function calculateSVGDimensions(newTextEntries, fontInfo, title) {
    /**
     *
     * @param {string} text
     * @param {import('../compatibleUnits/antdLikeSVGTag').AntdLikeSVGTag | undefined} tag
     */
    const calculateEntryWidth = (text, tag, font) => {
        // width of the longest text, the length of the tag itself and 25px of padding
        const t = getTextWidthInPixels(text, font) + 25;
        if (tag === undefined) {
            return t;
        }
        return t + tag.width;
    };

    let maxWidth = Math.max(
        ...newTextEntries.map(d => calculateEntryWidth(d.text, d.tag, fontInfo.bodyFont))
    );
    let rectHeight = newTextEntries.length * fontInfo.bodyFontSizePixels;
    if (title !== undefined) {
        rectHeight += fontInfo.titleFontSizePixels;
        const titleWidth = calculateEntryWidth(title.text, title.tag, fontInfo.titleFont);
        // case where the title is wider than all text entries. Could happen if there are no textentries, only the title.
        maxWidth = Math.max(maxWidth, titleWidth);
    }

    const svgHeight = rectHeight + 15;
    return { width: maxWidth, height: svgHeight };
}

/**
 * Has the following advantages:
 * 1. more flexible, allowing us to add in more complicated symbology, such as antd like tags for status
 * 2. text can be rendered in different colors without them getting messed up while zooming.
 *
 * Disadvantages:
 * 1. slow rendering
 * @param {Array<import('./labelPositioning/autoPositionedLabel').TextEntry>} newTextEntries
 * @param {string} font
 * @param {number} fontSizePixels
 * @param {import('./labelPositioning/autoPositionedLabel').TextEntryTitle} [title] which will appear in bold at the top of the label box.
 */
function buildSVGTextLabelSymbol(newTextEntries, fontInfo, title, titleColor) {
    const result = calculateSVGDimensions(newTextEntries, fontInfo, title);
    const svgWidth = result.width;
    const svgHeight = result.height;
    const divRef = document.createElement('div');

    const svg = d3
        .select(divRef)
        .append('svg')
        .attr('version', '1.1')
        .attr('id', 'layer_1')
        // the next two lines are essential or else openlayers won't display the SVG.
        .attr('xmlns', 'http://www.w3.org/2000/svg')
        .attr('xmlns:xlink', 'http://www.w3.org/1999/xlink')
        .attr('width', svgWidth)
        .attr('height', svgHeight);

    svg.append('rect')
        .attr('x', 1)
        .attr('y', 1)
        .attr('rx', 5)
        .attr('width', svgWidth - 5)
        .attr('height', svgHeight - 5)
        .attr('stroke', 'black')
        .style('stroke-width', 0.5)
        .attr('fill', 'white');

    const initialIndex = title === undefined ? 1 : 2;

    let i = initialIndex - 1;

    newTextEntries.forEach(d => {
        i += 1;

        if (d.parts) {
            // Text is broken into spans for different styles
            const txtSvg = svg
                .append('text')
                .attr('x', 5)
                .attr('y', i * fontInfo.bodyFontSizePixels + 4)
                .attr('font-size', fontInfo.bodyFontSizePixels)
                .attr('font-weight', fontInfo.bodyWeight)
                .attr('font-family', fontInfo.bodyFamily);

            d.parts.forEach(dp => {
                txtSvg.append('tspan').attr('fill', dp.fillColor).text(dp.text);
            });
        } else {
            // Single text of same color for the line
            svg.append('text')
                .attr('x', 5)
                .attr('y', i * fontInfo.bodyFontSizePixels + 4)
                .attr('font-size', fontInfo.bodyFontSizePixels)
                .attr('font-family', fontInfo.bodyFamily)
                .attr('font-weight', fontInfo.bodyWeight)
                .attr('fill', d.fillColor)
                .text(d.text);
        }
    });

    if (title !== undefined) {
        svg.append('text')
            .text(title.text)
            .attr('x', 5)
            .attr('y', fontInfo.titleFontSizePixels + 3)
            .attr('font-weight', fontInfo.titleWeight)
            .attr('font-size', fontInfo.titleFontSizePixels)
            .attr('font-family', fontInfo.titleFamily)
            .attr('fill', titleColor);

        if (title.tag !== undefined) {
            title.tag.appendToSVG(svg, svgWidth - title.tag.width - 10, 8);
        }
    }

    return svg.node().outerHTML;
}

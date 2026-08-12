import myw, { config, Plugin } from 'myWorld-client';

import { Feature } from 'ol';
import Point from 'ol/geom/Point';
import Style from 'ol/style/Style';

import { Text, Fill, Stroke, RegularShape } from 'ol/style';
import { along, length, transformTranslate, nearestPointOnLine } from '@turf/turf';
import { point, lineString } from '@turf/helpers';
import { DesignChangeWorkPointLabelLayer } from './designChangeWorkPointLabelLayer';

import { truncateString } from './strUtils';
import { isNullOrUndefined } from './utils';
import { fromLonLat } from 'ol/proj';

import ConstructionAnnoDialog from './ConstructionAnnoDialog';
import './coreMods';

export default class CommsCustomAnnoPlugin extends Plugin {
    static {
        this.prototype.messageGroup = 'ConstructionAnno';
    }

    /**
     * Shows Construction Anno Dialog
     */
    async showDialog() {

        this._setupLayer();
        if (!this.labelLayer) {
            myw.dialog( {contents: this.msg('need_layers'), title: this.msg('layers_title')});
            return;            
        }
        
        if (!this.dialog) {
            this.dialog = new ConstructionAnnoDialog({ owner: this });
        } else {
            this.dialog.open();
            this.dialog.render();
        }
        this.dialog.startGeomDrawMode();
    }

    constructor(owner, options) {
        super(owner, options);

        this.setting = config['custom.construction_anno'];

        this.segmentTypes = [];
        Object.values(config['mywcom.network_types']).forEach(networkCfg =>
            this.segmentTypes.push(networkCfg.segment_type)
        );

        this.useGeomOffset = this.setting.useOffsetGeom;
        this.annoLayerNames = this.setting.layerNames;
        this.active = false;

        this.app.ready.then(async () => {
            this.datasource = this.app.getDatasource('myworld');
            await this._setupLayer();
        });

        this.app.on('database-view-changed', ({ delta }) => {
            this._resetCache();
            this._handleDesignChange();
        });
    }

    _setupLayer() {

        if (this.labelLayer) return; // Nothing to do
        
        this.layerManager = this.app.map.layerManager;
        
        let zIndex;
        const lm = this.layerManager;
        this.annoLayers = [];
        this.annoLayerNames.forEach(name=> {
            const aLayer = lm.getLayer(name);
            if (aLayer) {                
                this.annoLayers.push(aLayer);
                const layerZIndex = aLayer.maplibLayer.getZIndex();
                
                if (zIndex===undefined) {
                    zIndex=layerZIndex;
                } else if (layerZIndex != undefined) {
                    zIndex = Math.max(zIndex,layerZIndex);
                }
            }
        });
               
        if (!this.annoLayers.length) {
            console.log("Anno layers not all available");
            return;
        }

        // TODO: determine if needed for Native app
        // if (myw.isNativeApp) {
        //     // On Anywhere, it is not enough to listen to overlayState-changed to know if they layer has its source set yet, or not.
        //     this.annoLayer.maplibLayer.addEventListener(
        //         'valid',
        //         this.annoLayer.bind(this)
        //     );
        // } else {
        //     this.app.on('overlayState-changed', e => {
        //         if (e.layer === this.annoLayer && this.annoLayer.isVisible === true) {
        //             this.reloadAnnoLayer();
        //         }
        //     });
        // }
        this.labelLayer = new DesignChangeWorkPointLabelLayer(
            this.app.map,
            zIndex
        );


        // TODO: see if anything special with whole group on/off
        
        // openlayers layer `change:visible` event DOES NOT get fired due to core weirdness
        this.app.on('overlayState-changed', e => {
            let isAnnoLayer = false;
            let visible = false;
            this.annoLayers.forEach( annoLayer => {
                if (annoLayer.isVisible)
                    visible = true;
                
                if (e.layer === annoLayer)
                    isAnnoLayer = true;
            });

            if (isAnnoLayer) {
                this.labelLayer.setVisible(visible);                
                if (visible) {
                    this.reloadLabelLayer();
                }
            }
        });

        this._handleDesignChange();
    }

    // Reset feature cache when design changes
    _resetCache() {
        this.featureCache = {};
    }

    async _handleDesignChange() {
        // Just clears labels if design open/closed
        this.clearPointSpanLayer();
    }

    clearPointSpanLayer() {
        this._resetCache();
        this.pointSpanFeatures = [];
        this.labelLayerFeatures = [];
        this.reloadLabelLayer();
    }

    // Update the points and spans layer with labels at the changes in the design
    async _updatePointSpanLayer(changes) {
        if (!this.datasource) return;

        const backgroundRadius =
            Math.max(changes.points.length, changes.spans.length) > 99 ? 23 : 21;

        const labelConfig = this.setting;
        const offsetDis = labelConfig?.offsetDistance || this.psOffsetDistance;
        const offsetAngle = labelConfig?.offsetAngle || this.psOffsetAngle;
        const units = { units: labelConfig?.units || this.psUnits };

        this.pointSpanFeatures = [];
        this.labelLayerFeatures = [];

        for (const pointData of changes.points) {
            // Will use records offset geometry if available
            const pointCoords = pointData.offsetCoords || pointData.coordinates;
            const pointGeom = point(pointCoords).geometry;
            const offsetGeom = transformTranslate(pointGeom, offsetDis, offsetAngle, units);

            const pointFeature = new Feature(new Point(offsetGeom.coordinates));

            this.pointSpanFeatures.push(pointFeature);

            const originalGeoemtryCoords = fromLonLat(pointData.coordinates);
            const anchorCoords = fromLonLat(offsetGeom.coordinates);
            this.labelLayerFeatures.push({
                selectUrn: pointData.selectUrn,
                title: {
                    text: pointData.label
                },
                titleColor: pointData.labelColor,
                originalGeometryX: originalGeoemtryCoords[0],
                originalGeometryY: originalGeoemtryCoords[1],
                anchorRadiusPixels: backgroundRadius,
                anchorX: anchorCoords[0],
                anchorY: anchorCoords[1],
                textEntries: pointData.textEntries,
                featureType: pointData.featureType,
                minZoom: pointData.minZoom,
                maxZoom: pointData.maxZoom
            });
        }

        for (const lineData of changes.spans) {
            const lineGeom = lineString(lineData.coordinates);
            let midPoint = along(lineGeom, length(lineGeom) / 2);

            // If using record offset geometry, get the closest point on that to the midpoint of the regular geometry
            // to help prevent the anchor point being far away
            if (lineData.offsetCoords) {
                const featureOffsetGeom = lineString(lineData.offsetCoords);
                midPoint = nearestPointOnLine(featureOffsetGeom, midPoint);
            }

            const offsetGeom = transformTranslate(midPoint.geometry, offsetDis, offsetAngle, units);

            const spanFeature = new Feature(new Point(offsetGeom.coordinates));

            this.pointSpanFeatures.push(spanFeature);

            const originalGeoemtryCoords = fromLonLat(midPoint.geometry.coordinates);
            const anchorCoords = fromLonLat(offsetGeom.coordinates);
            this.labelLayerFeatures.push({
                selectUrn: lineData.selectUrn,
                title: {
                    text: lineData.label
                },
                titleColor: lineData.labelColor,
                originalGeometryX: originalGeoemtryCoords[0],
                originalGeometryY: originalGeoemtryCoords[1],
                anchorRadiusPixels: backgroundRadius,
                anchorX: anchorCoords[0],
                anchorY: anchorCoords[1],
                textEntries: lineData.textEntries,
                featureType: lineData.featureType,
                minZoom: lineData.minZoom,
                maxZoom: lineData.maxZoom                
            });
        }

        this.reloadLabelLayer();
    }

    /**
     * @private
     */
    reloadLabelLayer() {
        if (this.labelLayer !== undefined) {

            const fts = this.visibleFeatureTypes();
            
            this.labelLayer.clear();
            this.labelLayerFeatures.forEach(d => {
                if (fts.indexOf(d.featureType) !== -1)
                    this.labelLayer.addAnnotation(d);
            });

            this.labelLayer.render();
        }
    }

    async refreshAnnos(geom) {
        const delta = this.datasource.getDelta();
        const data = {
            delta: delta,
            geometry: JSON.stringify(geom)
        };

        const result = await this.datasource.modulePost(
            'modules/comms_custom_anno/bounds_annos',
            data
        );
        const changes = await this.processAnnoData(result);

        await this._updatePointSpanLayer(changes);

        return { exceeded_limit: result.exceeded_limit };
    }

    isSegment(feature) {
        return this.segmentTypes.indexOf(feature.type) !== -1;
    }

    async processAnnoData(data) {
        const points = [];
        const spans = [];

        const result = { points: points, spans: spans };

        const settings = this.setting;
        const characterLimit = settings.textLabelCharacterLimit;

        const defaultColor = settings.defaultTextColor;
        const statusColors = settings.statusColors;
        const locDiffColor = settings.locDiffColor;

        // Cache features to reduce requests
        const featureUrns = data.loc.map(entry => entry.feature_urn);
        const features = await this.cacheFeatures(featureUrns);

        // Cache cables to reduce requests
        const segs = features.filter(feature => this.isSegment(feature));
        await this.cacheReferenceField(segs, 'cable');

        for (const entry of data.loc) {
            let rec = await this.getFeature(entry.feature_urn);
            if (!rec) continue;

            let selectUrn = rec.getUrn();

            const ft = rec.getType();

            const cfg = settings.features[ft];

            const textEntries = [];

            let fieldFeature = rec;

            if (this.isSegment(rec)) {
                const cableUrn = rec.properties.cable;
                if (cableUrn) {
                    const cableRec = await this.getFeature(rec.properties.cable);
                    if (!cableRec) {
                        console.log('Anno: Skipping segment with no cable', rec);
                        continue;
                    } else {
                        fieldFeature = cableRec;
                        selectUrn = cableRec.getUrn();
                    }
                }
            }

            let titleStr = fieldFeature.properties[cfg.title_field];
            titleStr = this.safeValue(titleStr, characterLimit);

            let statusTextColor =
                statusColors[fieldFeature.properties.inventory_status_code] || defaultColor;

            cfg.body_fields.forEach(fname => {
                if (fname == 'loc') {
                    entry.loc.forEach(locRow => {
                        // Note that if there is no master record, just treat it all as matching in the delta
                        const rowMatches =
                            !entry.master_rec_exists ||
                            (locRow.master_name == locRow.delta_name &&
                                locRow.master_low == locRow.delta_low &&
                                locRow.delta_low == locRow.delta_low);

                        const rowColor = rowMatches ? statusTextColor : locDiffColor;

                        const rangeStr = this.rangeStr(locRow.delta_low, locRow.delta_high);
                        const deltaStr = `${locRow.delta_name}: ${rangeStr}`;

                        if (rowMatches) {
                            textEntries.push({
                                text: deltaStr,
                                fillColor: rowColor,
                                tag: undefined
                            });
                        } else {
                            const masterRangeStr = this.rangeStr(
                                locRow.master_low,
                                locRow.master_high
                            );
                            const masterStr = `${locRow.master_name}: ${masterRangeStr}`;
                            const mismatchStr = `(${masterStr}) ${deltaStr}`;

                            textEntries.push({
                                text: mismatchStr,
                                fillColor: rowColor,
                                tag: undefined
                            });
                        }
                    });
                } else {
                    let fval = fieldFeature.properties[fname];
                    fval = this.safeValue(fval, characterLimit);

                    if (fval) textEntries.push({ text: fval, fillColor: statusTextColor });
                }
            });

            if (!titleStr && !textEntries.length) continue; // Nothing to render for the label

            let offsetGeom;
            let offsetCoords;
            if (this.useGeomOffset) {
                offsetGeom = fieldFeature.secondary_geometries?.offset_geom;
                offsetCoords = offsetGeom?.coordinates;
            }

            const change = {
                label: titleStr,
                labelColor: statusTextColor,
                coordinates: rec.geometry.coordinates,
                textEntries: textEntries,
                featureType: ft,
                selectUrn: selectUrn,
                offsetCoords: offsetCoords,
                minZoom: cfg.min_zoom,
                maxZoom: cfg.max_zoom
            };
            
            const geomType = offsetGeom ? offsetGeom.type : rec.geometry.type;
            if (geomType == 'Point') points.push(change);
            else spans.push(change);
        }

        // No further need for the cache
        this._resetCache();

        return result;
    }

    safeValue(val, characterLimit) {
        if (val === null || val === undefined) return;

        val = `${val}`;
        val = truncateString(val, characterLimit, true);
        return val.trim();
    }
    async cacheFeatures(urns) {
        const features = await this.datasource.getFeaturesByUrn(urns);
        for (const feature of features) {
            await feature.ensure('calculated');
            this.featureCache[feature.getUrn()] = feature;
        }

        return features;
    }

    async cacheReferenceField(features, fname) {
        const urns = features.map(feature => feature.properties[fname]).filter(Boolean);
        return this.cacheFeatures(urns);
    }

    async getFeature(urn) {
        if (!urn) return;
        let feature = this.featureCache[urn];

        if (!feature && feature !== null) {
            try {
                feature = await this.datasource.getFeatureByUrn(urn);
                await feature.ensure('calculated');
            } catch (e) {
                feature = null;
                console.error('No feature for URN', urn, e);
            }

            this.featureCache[urn] = feature;
        }
        return feature;
    }

    rangeStr(lowCount, highCount) {
        if (lowCount === highCount) return `${lowCount}`;
        return `${lowCount}-${highCount}`;
    }

    async selectLabelFeatures(latLng, ignoreUrns = []) {
        const svgLayer = this.labelLayer?.svgLayer;
        if (!svgLayer) return [];

        const map = this.app.map;
        const pixel = map.latLngToPixel(latLng);

        const selectFeatureUrns = [];
        map.forEachFeatureAtPixel(
            pixel,
            feature => {
                if (feature.get('layer') == 'work_point_labels') {
                    const urn = feature.get('selectUrn');
                    if (ignoreUrns.indexOf(urn) === -1 && selectFeatureUrns.indexOf(urn))
                        selectFeatureUrns.push(feature.get('selectUrn'));
                }
            },
            {
                layerFilter: checkLayer => {
                    return checkLayer === svgLayer;
                }
            }
        );

        const selectFeatures = [];
        for (const urn of selectFeatureUrns) {
            try {
                const feature = await this.datasource.getFeatureByUrn(urn);
                selectFeatures.push(feature);
            } catch (e) {
                console.error(e);
            }
        }
        return selectFeatures;
    }

    /**
     * Returns list of currently visible feature types from layers of interest
     */
    visibleFeatureTypes() {

        const fts = [];
        this.annoLayers.forEach( aLayer => {
            if (aLayer.isVisible) {

                const layerName = aLayer.layerDef.name;

                for (const [featureType, featureCfg] of Object.entries(this.setting.features)) {                    
                    if (featureCfg.layer == layerName)
                        fts.push(featureType);
                };
            }
        });
        return fts;
    }
}

CommsCustomAnnoPlugin.prototype.buttons = {
    dialog: class extends myw.PluginButton {
        static {
            this.prototype.titleMsg = 'open_dialog';
            this.prototype.imgSrc = 'modules/custom/images/toolbar/construction-anno.svg';
        }

        async action() {
            this.owner.showDialog();
        }
    }
};

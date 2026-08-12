import myw, {GeomDrawMode,DisplayMessage} from 'myWorld-client';
import {isEqual, template} from 'underscore';

/**
 * @class ConstructionAnnoDialog
 * @extends myw.Dialog
 */
export default class ConstructionAnnoDialog extends myw.Dialog {
    static {
        this.prototype.messageGroup = 'ConstructionAnno';
        this.mergeOptions({
            title: '{:title}',
            modal: false,
            destroyOnClose: false,
            buttons: {
                close: {
                    text: '{:close_btn}',
                    class: 'right',
                    click() {
                        this.close();
                    }
                },
                clear: {
                    text: '{:clear}',
                    click() {
                        this.clear();
                    }
                },
                run: {
                    text: '{:run}',
                    class: "primary-btn",
                    click() {
                        this.run();
                    }
                }
            }
        });
    }


    async render() {
        this.$el.empty();
        
        const info = $("<div>").text(this.msg("instructions"));        
        this.$el.append( info );

        this.msgDiv = $("<div>", {class:"message-container", style: "padding-top:8px"})
        this.$el.append( this.msgDiv );
        
        return super.render();
    }


    
    /**
     * Gather data for construction labels
     */
    async run() {
        const geom = this.getPolygon();

        if (!geom) {
            this.displayMessage( this.msg('need_geom'), 'error' );
            return;
        }

        this.displayMessage( "Running", 'info');

        this.lastGeom = geom;
        
        let result;
        try {
            result = await this.options.owner.refreshAnnos(geom);

        } catch(error) {
            console.error(error);
            this.displayMessage( this.msg('failed',{error:error}), 'error' );
        }

        if (!result) return;
            
        if (result.exceeded_limit)
            this.displayMessage( this.msg('too_many'), 'alert');
        else                    
            this.close();
    }


    getPolygon() {
        let geom = this.geomDrawMode.getGeometry();

        const coords = geom?.coordinates?.[0];
        if (!coords) return;
        
        // Close polygon automatically
        if (
            geom?.type === 'Polygon' &&
            coords.length > 2 &&
            !isEqual(coords[0], coords[coords.length - 1])
        ) {
            coords.push(coords[0]);
        }

        if (coords.length < 3)
            return;
        
        return geom;
    }
    

    startGeomDrawMode() {
        this.endGeomDrawMode();
        
        const m = this.app.map;

        this.geomDrawMode = new GeomDrawMode(m, {
            geomType: 'Polygon',
            rotatable: false
        });

        m.setInteractionMode(this.geomDrawMode);

        if (this.lastGeom)
            this.geomDrawMode.setFeatureCoords(this.lastGeom.coordinates);
    }
        
    close(options={}) {
        this.endGeomDrawMode();
        super.close(options);
    }

    endGeomDrawMode() {
        if (!this.geomDrawMode)
            return;
        
        this.app.map.disableEditMode();
        this.geomDrawMode = undefined;
    }

    clear() {
        this.lastGeom = undefined;
        this.startGeomDrawMode();
        this.options.owner.clearPointSpanLayer();
    }

    displayMessage(message,type) {
        new DisplayMessage( { el: this.msgDiv, type: type, message: message });
    }
}

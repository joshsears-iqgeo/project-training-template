import { MyWorldDatasource } from 'myWorld-client';



/**
 * Enhance the datasource map click selection to include construction anno selection
 */
const origSelectMethod = MyWorldDatasource.prototype.select;
MyWorldDatasource.prototype.select = async function(...args) {

    const features = await origSelectMethod.apply(this,args);

    try {
        const selectionPoint = args[0];
        const p = myw.app.plugins.CommsCustomAnno;
        if (p) {
            const urns = features.map( feature => feature.getUrn() );
            const labelFeatures = await p.selectLabelFeatures(args[0],urns);

            // TODO: option in settings to control if label selection is addition or override
            labelFeatures.forEach( feature => features.push(feature));
        }
        
    } catch(e) {
        console.error("Failed constuction anno select",e);
    }

    return features;
}

import myw from 'myWorld-client';
import 'modules/comms/js/main.mywcom'; // comms module
import 'modules/comms/js/api/commsDsApi';


import CommsCustomAnnoPlugin from './construction_anno/CommsCustomAnnoPlugin';


//Register the module to trigger localization for custom folder
myw.localisation.loadModuleLocale('custom');

//Desktop layout
const desktopLayoutDef = myw.applicationDefinition.layouts.desktop;

//reordering the contents inside details tab
const detailsTab = desktopLayoutDef.controls.tabControl[1].tabs.find(x => x.id === 'details');
const detailsControlPlugins = detailsTab.control[1].pluginIds;
let idx = detailsControlPlugins.indexOf('relatedFeatures');
if (idx !== -1) {
    detailsControlPlugins.splice(idx, 1);
    detailsControlPlugins.unshift('relatedFeatures');
}

//reference to top toolbar buttons
const desktopToolbarButtons = desktopLayoutDef.controls.toolbar[1].buttons;

//Applications list of plugins
const plugins = myw.applicationDefinition.plugins;

plugins['CommsCustomAnno'] = CommsCustomAnnoPlugin;



//Customized LOC no longer applicable
// plugins['conduitManager'] = LocConduitManagerForEnvCodeUpdate;

desktopToolbarButtons.push(
    'CommsCustomAnno.dialog'
);

//reference to top tool mode plugin
const toolModePlugin = plugins['toolsMode'][1].toolButtons;

//Commented till further 2.3
//toolModePlugin.push('OffsetTrace.activate');

//Registers the tooltip where a feature is clicked.Currently implemented for LOC
//Customized LOC no longer needed
// myw.LocToolTip = LocToolTip;

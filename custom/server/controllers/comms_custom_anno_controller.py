from pyramid.view import view_config
import json
from geojson import GeoJSON,loads
from myworldapp.core.server.base.geom.myw_geometry import MywGeometry
import myworldapp.core.server.controllers.base.myw_globals as myw_globals
from myworldapp.core.server.controllers.base.myw_controller import MywController
from myworldapp.modules.comms.server.api.network_view import NetworkView
from myworldapp.modules.comms.server.base.readonly_feature_view import ReadonlyFeatureView
from myworldapp.modules.comms.server.validation.delta_manager import DeltaManager


class CommsCustomAnnoController(MywController):
    """
    Controller used to derive information for construction anno labels and
    handles compare of master and delta LOC
    """
    
    def __init__(self, request):

        super().__init__(request)
        
        self.db = myw_globals.db
        self.master_view = ReadonlyFeatureView(self.db.view())
        

    @view_config(
        route_name="comms_custom_anno_controller.bounds_annos",
        request_method="POST",
        renderer="json"
    )
    def bounds_annos(self):
        """
        Gathers features in bounds and also LOC info
        """

        self.current_user.assertAuthorized(self.request)

        delta = self.get_param(self.request, "delta")

        factory = lambda ob: GeoJSON.to_instance(ob)
        geom_json = loads(self.get_param(self.request,"geometry"), object_hook=factory)
        geom = MywGeometry.decode(geom_json)
        db_view = self.db.view(delta)

        master_nv = NetworkView(self.master_view)
        master_loc_mgr = master_nv.loc_mgr

        # TODO: may not be in a delta so these will be the same as master
        delta_nv = NetworkView(db_view)
        delta_loc_mgr = delta_nv.loc_mgr

        cfg = self.db.setting('custom.construction_anno')

        max_anno = cfg['max'];

        exceeded_limit = False
        
        result = []
        for ft,ft_fields in cfg['features'].items():

            if exceeded_limit:
                break
            
            include_loc = "loc" in ft_fields['body_fields']

            loc_side = ft_fields['loc_side']
            
            tab = db_view.table(ft)
            
            primary_geom_name = tab.descriptor.primary_geom_name
            geom_field = tab.field(primary_geom_name)

            pred = geom_field.geomIntersects(geom)

            for rec in tab.filter(pred):

                if len(result) >= max_anno:
                    exceeded_limit = True
                    break
                
                urn = rec._urn()

                # TODO: reduce lookups here as already have record and may not be in a delta
                master_rec = self.master_view.get( urn )
                delta_rec = db_view.get( urn )

                # TODO: reduce LOC retrieval and compare here if we are in master
                master_count = 0
                delta_count = 0
                
                # Error handling required incase data with integrity issues
                try:
                    master_loc = master_loc_mgr.getLoc(master_rec,loc_side) if master_rec and include_loc else []
                    master_tech = master_loc_mgr.getTechFor(master_rec,loc_side) if master_rec and include_loc else None
                    master_count = master_loc_mgr.getPinCount(master_rec,master_tech,loc_side) if master_tech and include_loc else 0
                except Exception as e:
                    print("Construction Anno ERROR",master_rec,e)
                    master_loc = []
                    
                try:
                    delta_loc = delta_loc_mgr.getLoc(delta_rec,loc_side) if delta_rec and include_loc else []
                    delta_tech = delta_loc_mgr.getTechFor(delta_rec,loc_side) if delta_rec and include_loc else None
                    delta_count = delta_loc_mgr.getPinCount(delta_rec,delta_tech,loc_side) if delta_tech and include_loc else 0
                except Exception as e:
                    print("Construction Anno ERROR",delta_rec,e)
                    delta_loc = []


                # Determine max number of ports/strands to handle where LOC hasn't been set on all ports                                    
                expanded_master_loc = self.expandLoc(master_loc,master_count)
                expanded_delta_loc = self.expandLoc(delta_loc,delta_count)
        
                compressed_loc = self.compressCompareLoc(expanded_delta_loc,expanded_master_loc)
                
                result.append({
                    'feature_urn': urn,
                    'loc':compressed_loc,
                    'master_rec_exists': master_rec is not None,
                    'delta_rec_exists': delta_rec is not None })
                

        # TODO: change keys
        return { 'loc':  result, 'exceeded_limit': exceeded_limit }
    
    
    def expandLoc(self,loc_info,pin_count):
        """
        Expand the LOC into an array
        """

        default_loc_name = "XD" # TODO: move to setting
        
        expanded_info = []

        for entry in loc_info:
            for i in range(entry['low'],entry['high']+1):
                expanded_info.append( {'n':i,
                                       'name':entry['name'] or default_loc_name,
                                       'status':entry['status']} )

        # Include any additional rows to complete the full pin range
        for i in range(len(expanded_info)+1,pin_count+1):
            expanded_info.append({'n':i,
                                  'name':default_loc_name,
                                  'status':""})
                        
        return expanded_info


    def compressCompareLoc(self,delta_loc,master_loc):
        """
        Compress LOC into ranges, taking account of comparing master loc to delta as it goes
        """

        n_rows = max( len(delta_loc), len(master_loc) )

        compressed_config = []

        current = None

        default_loc_name = "XD" # TODO: move to setting
        
        for i in range(0,n_rows):

            delta_row = delta_loc[i] if i+1 <= len(delta_loc) else { 'name': default_loc_name, 'status': "", 'n': i+1 }
            master_row = master_loc[i] if i+1 <= len(master_loc) else { 'name': default_loc_name, 'status': "", 'n': i+1 }

            if current is None:
                current = { 'master_name': master_row['name'],
                            'master_status': master_row['status'],
                            'master_low': master_row['n'],
                            'master_high': master_row['n'],

                            'delta_name': delta_row['name'],
                            'delta_status': delta_row['status'],
                            'delta_low': delta_row['n'],
                            'delta_high': delta_row['n'] }

                compressed_config.append(current)

            else:
                if ( master_row['name'] == current['master_name'] and
                     master_row['status'] == current['master_status'] and
                     master_row['n'] == current['master_high']+1 and

                     delta_row['name'] == current['delta_name'] and
                     delta_row['status'] == current['delta_status'] and
                     delta_row['n'] == current['delta_high']+1 ):

                    current['master_high'] +=1
                    current['delta_high'] +=1

                else:
                    current = { 'master_name': master_row['name'],
                                'master_status': master_row['status'],
                                'master_low': master_row['n'],
                                'master_high': master_row['n'],
                                
                                'delta_name': delta_row['name'],
                                'delta_status': delta_row['status'],
                                'delta_low': delta_row['n'],
                                'delta_high': delta_row['n'] }

                    compressed_config.append(current)
                                          
        return compressed_config


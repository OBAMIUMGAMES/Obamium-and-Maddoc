/**
 * ONU-KORO's pictures as JPEG (dist/world/onu-tex.js, built by tools/build-web.mjs): where the GPU has no ASTC
 * (tools/onu/textures.mjs).
 */
import t_karst_c from 'optional:../../../../assets/world/onu/tex/karst_c.jpg';
import t_karst_n from 'optional:../../../../assets/world/onu/tex/karst_n.jpg';
import t_damp_c from 'optional:../../../../assets/world/onu/tex/damp_c.jpg';
import t_damp_n from 'optional:../../../../assets/world/onu/tex/damp_n.jpg';
import t_excavated_c from 'optional:../../../../assets/world/onu/tex/excavated_c.jpg';
import t_excavated_n from 'optional:../../../../assets/world/onu/tex/excavated_n.jpg';
import t_dwelling_c from 'optional:../../../../assets/world/onu/tex/dwelling_c.jpg';
import t_dwelling_n from 'optional:../../../../assets/world/onu/tex/dwelling_n.jpg';
import t_tiles_c from 'optional:../../../../assets/world/onu/tex/tiles_c.jpg';
import t_tiles_n from 'optional:../../../../assets/world/onu/tex/tiles_n.jpg';
import t_foundation_c from 'optional:../../../../assets/world/onu/tex/foundation_c.jpg';
import t_foundation_n from 'optional:../../../../assets/world/onu/tex/foundation_n.jpg';
import t_room_c from 'optional:../../../../assets/world/onu/tex/room_c.jpg';
import t_room_n from 'optional:../../../../assets/world/onu/tex/room_n.jpg';
import t_basalt_c from 'optional:../../../../assets/world/onu/tex/basalt_c.jpg';
import t_basalt_n from 'optional:../../../../assets/world/onu/tex/basalt_n.jpg';
import t_bedrock_c from 'optional:../../../../assets/world/onu/tex/bedrock_c.jpg';
import t_bedrock_n from 'optional:../../../../assets/world/onu/tex/bedrock_n.jpg';
import t_lightstone_c from 'optional:../../../../assets/world/onu/tex/lightstone_c.jpg';
import t_lightstone_n from 'optional:../../../../assets/world/onu/tex/lightstone_n.jpg';
import t_suva_stone_c from 'optional:../../../../assets/world/onu/tex/suva_stone_c.jpg';
import t_suva_stone_n from 'optional:../../../../assets/world/onu/tex/suva_stone_n.jpg';
import t_suva_masks_c from 'optional:../../../../assets/world/onu/tex/suva_masks_c.jpg';
import t_suva_masks_n from 'optional:../../../../assets/world/onu/tex/suva_masks_n.jpg';
import t_suva_gold_c from 'optional:../../../../assets/world/onu/tex/suva_gold_c.jpg';
import t_suva_gold_n from 'optional:../../../../assets/world/onu/tex/suva_gold_n.jpg';

const registry = window.__worldData || (window.__worldData = {});
/** @returns {{tex:Object<string,{c:Uint8Array,n:Uint8Array}>}} each material's colour and normal map (JPEG bytes) */
registry['onu-tex'] = () => ({
  tex: Object.fromEntries(Object.entries({ karst: [t_karst_c, t_karst_n], damp: [t_damp_c, t_damp_n], excavated: [t_excavated_c, t_excavated_n], dwelling: [t_dwelling_c, t_dwelling_n], tiles: [t_tiles_c, t_tiles_n], foundation: [t_foundation_c, t_foundation_n], room: [t_room_c, t_room_n], basalt: [t_basalt_c, t_basalt_n], bedrock: [t_bedrock_c, t_bedrock_n], lightstone: [t_lightstone_c, t_lightstone_n], suva_stone: [t_suva_stone_c, t_suva_stone_n], suva_masks: [t_suva_masks_c, t_suva_masks_n], suva_gold: [t_suva_gold_c, t_suva_gold_n] }).filter(([, [c, n]]) => c.length && n.length).map(([k, [c, n]]) => [k, { c, n }])),
});

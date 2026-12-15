import textures from './texture-library.json' with {type:'json'};
import type { DirectorWorld } from './director.ts';

export const genres = ['care','matching','craft','words','rpg','explore'] as const;
export type GameGenre = typeof genres[number];
export const genreLabels: Record<GameGenre,string> = {
  care:'Забота',matching:'Головоломка',craft:'Песочница',words:'Словесная игра',rpg:'Приключение',explore:'Исследование'
};
// Downloaded CC0 Kenney models. IDs are stable across the worker and player.
export const characters = {
  cat:{file:'cube-pets--animal-cat',path:'cube-pets/animal-cat',words:'кот кошка котёнок котенок тигр cat'},
  fox:{file:'quaternius--fox',path:'quaternius/animals_pack/Fox',words:'лиса лис лисёнок лисенок fox'},
  bear:{file:'cube-pets--animal-polar',path:'cube-pets/animal-polar',words:'мишка медведь медвежонок белый bear'},
  rabbit:{file:'cube-pets--animal-bunny',path:'cube-pets/animal-bunny',words:'заяц кролик зайчонок rabbit bunny'},
  raccoon:{file:'mint--cartoon-raccoon',path:'mint/cartoon-raccoon',words:'енот енотик енота еноту полоскун raccoon'},
  octopus:{file:'mint--cartoon-octopus',path:'mint/cartoon-octopus',preview:'mint--cartoon-octopus.webp',words:'осьминог осьминожка осьминога осьминогу octopus'},
  dog:{file:'quaternius--dog',path:'quaternius/animals_pack/Husky',words:'собака пёс пес щенок собачка dog'},
  panda:{file:'cube-pets--animal-panda',path:'cube-pets/animal-panda',words:'панда panda'},
  penguin:{file:'cube-pets--animal-penguin',path:'cube-pets/animal-penguin',words:'пингвин птица penguin'},
  bee:{file:'quaternius--bee',path:'quaternius/platformer_game_pack/Bee',words:'пчела пчёлка пчелка жужа bee'},
  crab:{file:'cube-pets--animal-crab',path:'cube-pets/animal-crab',words:'краб рак crab'},
  fish:{file:'quaternius--fish',path:'quaternius/cute_fish_pack/Clownfish',words:'рыба рыбка рыбёшка fish'},
  tiger:{file:'cube-pets--animal-tiger',path:'cube-pets/animal-tiger',words:'тигр тигрёнок лев lion tiger'},
  robot:{file:'quaternius--robot',path:'quaternius/animatedrobot__Robot',words:'робот андроид киборг robot cyborg'},
  frog:{file:'quaternius--frog',path:'quaternius/easyenemy__Frog',words:'лягушка жаба frog'},
  dragon:{file:'quaternius--dragon',path:'quaternius/animatedmonster__Dragon',words:'дракон дракончик dragon'},
  astronaut:{file:'space-kit--astronauta',path:'space-kit/astronauta',words:'космонавт астронавт astronaut космический'},
  adventurer:{file:'animated-characters-protagonists--adventurer',path:'animated-characters-protagonists/adventurer',words:'путешественник рыцарь герой искатель adventurer'},
  explorer:{file:'mini-characters--character-female-a',path:'mini-characters/character-female-a',words:'девочка принцесса девочка исследователь girl'},
  traveler:{file:'mini-characters--character-male-a',path:'mini-characters/character-male-a',words:'мальчик принц путешественник boy'}
} as const;
export type CharacterId = keyof typeof characters;
export type TextureId = keyof typeof textures;
export const worldTextures: Record<DirectorWorld, readonly TextureId[]> = {
  forest:['forest_ground_04','grass_path_2','ambient_grass_004'],garden:['leafy_grass','grass_path_2','ambient_grass_004'],
  space:['blue_floor_tiles_01','metal_plate_02'],sea:['coral_ground_02','coast_sand_01'],
  city:['aerial_asphalt_01','brick_floor_02'],ice:['snow_01','dark_rock','ambient_snow_015'],
  desert:['dry_ground_01','coast_sand_01','ambient_ground_054'],mountains:['dark_rock','forest_ground_04','ambient_ground_054']
};
export const textureLibrary = textures;
export function validAssetSelection(hero:unknown, texture:unknown) {
  return typeof hero==='string' && Object.hasOwn(characters,hero) &&
    typeof texture==='string' && Object.hasOwn(textures,texture);
}

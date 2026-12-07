export const themes = [
  {id:'normal', en:'Normal', he:'רגיל', symbol:'✦'},
  {id:'barbie', en:'Barbie', he:'ברבי', symbol:'✧'},
  {id:'pokemon-1', en:'Pokémon #1', he:'פוקימון 1', symbol:'ϟ'},
  {id:'pokemon-2', en:'Pokémon #2', he:'פוקימון 2', symbol:'◆'},
  {id:'toy-story', en:'Toy Story', he:'צעצוע של סיפור', symbol:'★'},
];

export const themeById = id => themes.find(theme => theme.id === id) ?? themes[0];

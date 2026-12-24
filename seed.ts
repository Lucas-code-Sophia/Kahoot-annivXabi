import { config } from "./config.ts";
const people = [
  "Inès",
  "Noé",
  "Lou",
  "Sam",
  "Alix",
  "Malo",
  "Léa",
  "Robin",
].map((firstName, i) => ({ firstName, id: "p" + i, archived: false }));
export const seed = {
  schemaVersion: 1,
  people,
  questions: `a apporté un ananas à la place du gâteau
a dormi dans une cabane à oiseaux géante
a pris le train en chaussons
a confondu le sucre et le sel dans les crêpes
a appris à jongler avec des citrons
a gagné un concours de grimaces
a donné un nom à son aspirateur
a fait du karaoké dans un ascenseur
a retrouvé ses clés au congélateur
a tricoté un bonnet pour son chat
a commandé cent bougies par erreur
a rencontré son voisin à Tokyo
a traversé la ville déguisé en fraise
a pris un flamant rose gonflable en stop
a installé une tente dans son salon
a reçu trois fois le même livre
a offert une plante en plastique et l’a arrosée
a déjà fait une sieste sur un paddle
a appris le morse pendant les vacances
a envoyé une carte postale à son futur soi
a fait un gâteau de onze étages
a invité un inconnu à un mariage par SMS
a joué du ukulélé dans le métro
a fabriqué une boule disco en carton
a fini un marathon en tutu
a oublié son vélo devant la boulangerie
a dansé toute une nuit avec deux chaussures différentes
a tenté de dresser une poule
a appelé son poisson rouge Mozart
a soufflé ses bougies avec un éventail`
    .split("\n")
    .map((t, i) => {
      const choices = Array.from(
        { length: i % 2 ? 4 : 2 },
        (_, j) => people[(i + j) % 8].id,
      );
      return {
        id: "demo" + i,
        text: "Qui " + t + " ?",
        choices,
        correctId: choices[(i * 3 + Math.floor(i / 2)) % choices.length],
        seconds: config.seconds,
        active: true,
        note: i ? "" : "La pâtisserie était fermée !",
        demo: true,
      };
    }),
};

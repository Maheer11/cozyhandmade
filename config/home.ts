// Photos for the homepage (option D "fashion shop" design, 2026-12-26).
// Current shop photos from Cloudinary, chosen from the products she sells
// today. To change one, paste another Cloudinary URL and describe the new
// photo in `alt`.

export interface HomePhoto {
  src: string;
  alt: string;
}

/** Big photo at the top of the homepage, beside "Your piece, your colours". */
export const HOME_HERO_PHOTO: HomePhoto = {
  src: "https://res.cloudinary.com/dr8tokw2e/image/upload/f_auto,q_auto,w_1600,c_limit/v1795019135/product-images/lssbipac4e0qvlfg7esi.heic",
  alt: "A brown, cream and white striped chunky throw on a sofa beside a lamp",
};

/** Photo beside "The bespoke process". */
export const HOME_PROCESS_PHOTO: HomePhoto = {
  src: "https://res.cloudinary.com/dr8tokw2e/image/upload/f_auto,q_auto,w_1600,c_limit/v1795019186/product-images/sgsanvncqfcvqzjziefd.heic",
  alt: "Close-up of chunky brown, rust and cream stitches",
};

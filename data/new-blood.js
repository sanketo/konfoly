// TVmaze (CC BY-SA), IMDb via Cinemeta
const episodeTitlesRu=[], importanceCatalog={};
const externalRatingData={"series":{"imdb":{"id":"tt14164730","score":8}},"episodeSource":"TVmaze","episodes":{"1:1":{"score":8.2,"url":"https://www.tvmaze.com/episodes/2211888/dexter-new-blood-1x01-cold-snap"},"1:2":{"score":8,"url":"https://www.tvmaze.com/episodes/2211889/dexter-new-blood-1x02-storm-of-fuck"},"1:3":{"score":8.2,"url":"https://www.tvmaze.com/episodes/2211890/dexter-new-blood-1x03-smoke-signals"},"1:4":{"score":8.3,"url":"https://www.tvmaze.com/episodes/2211891/dexter-new-blood-1x04-h-is-for-hero"},"1:5":{"score":8.2,"url":"https://www.tvmaze.com/episodes/2211892/dexter-new-blood-1x05-runaway"},"1:6":{"score":8.7,"url":"https://www.tvmaze.com/episodes/2211893/dexter-new-blood-1x06-too-many-tuna-sandwiches"},"1:7":{"score":8.3,"url":"https://www.tvmaze.com/episodes/2211894/dexter-new-blood-1x07-skin-of-her-teeth"},"1:8":{"score":8.6,"url":"https://www.tvmaze.com/episodes/2211896/dexter-new-blood-1x08-unfair-game"},"1:9":{"score":8.9,"url":"https://www.tvmaze.com/episodes/2211951/dexter-new-blood-1x09-the-family-business"},"1:10":{"score":7.5,"url":"https://www.tvmaze.com/episodes/2211960/dexter-new-blood-1x10-sins-of-the-father"}}};
const episodeCatalog=[
{"season":1,"episode":1,"title":"Cold Snap","airdate":"2021-11-07","image":"https://static.tvmaze.com/uploads/images/medium_landscape/373/933741.jpg","description":"В Айрон-Лейке Декстер живёт под чужим именем и работает в магазине охотничьих товаров. Настойчивый покупатель нарушает его тщательно выстроенный распорядок."},
{"season":1,"episode":2,"title":"Storm of Fuck","airdate":"2021-11-14","image":"https://static.tvmaze.com/uploads/images/medium_landscape/375/937715.jpg","description":"Весь город выходит на поиски пропавшего Мэтта. Декстеру приходится одновременно следить за поисками и привыкать к роли отца."},
{"season":1,"episode":3,"title":"Smoke Signals","airdate":"2021-11-21","image":"https://static.tvmaze.com/uploads/images/medium_landscape/376/942401.jpg","description":"Новые улики заставляют полицию пересмотреть версию исчезновения Мэтта. Харрисон проводит первый день в местной школе."},
{"season":1,"episode":4,"title":"'H' Is for Hero","airdate":"2021-11-28","image":"https://static.tvmaze.com/uploads/images/medium_landscape/378/947189.jpg","description":"После происшествия в школе Харрисона называют героем. Декстер изучает следы крови и начинает сомневаться в рассказе сына."},
{"season":1,"episode":5,"title":"Runaway","airdate":"2021-12-05","image":"https://static.tvmaze.com/uploads/images/medium_landscape/380/951708.jpg","description":"Вечеринка старшеклассников заканчивается для Харрисона поездкой в больницу. Декстер разыскивает продавца таблеток, а Анджела отправляется на конференцию."},
{"season":1,"episode":6,"title":"Too Many Tuna Sandwiches","airdate":"2021-12-12","image":"https://static.tvmaze.com/uploads/images/medium_landscape/382/956731.jpg","description":"Анджела требует объяснений после неожиданного открытия. Декстер пытается выяснить, как много о нём знает автор криминального подкаста Молли."},
{"season":1,"episode":7,"title":"Skin of Her Teeth","airdate":"2021-12-19","image":"https://static.tvmaze.com/uploads/images/medium_landscape/384/961870.jpg","description":"Находка в пещере даёт Анджеле повод вернуться к старому делу. Декстер замечает, что Курт всё сильнее влияет на Харрисона."},
{"season":1,"episode":8,"title":"Unfair Game","airdate":"2021-12-26","image":"https://static.tvmaze.com/uploads/images/medium_landscape/385/964439.jpg","description":"Раненый Декстер скрывается в зимнем лесу от вооружённого преследователя. До возвращения в город ему нужно понять, что угрожает сыну."},
{"season":1,"episode":9,"title":"The Family Business","airdate":"2022-01-02","image":"https://static.tvmaze.com/uploads/images/medium_landscape/387/968949.jpg","description":"На рождественских каникулах Декстер решается рассказать Харрисону о своём прошлом. Вдвоём они осматривают владения Курта."},
{"season":1,"episode":10,"title":"Sins of the Father","airdate":"2022-01-09","image":"https://static.tvmaze.com/uploads/images/medium_landscape/388/971762.jpg","description":"Анджела собирает улики против Декстера. План начать с сыном новую жизнь зависит от того, успеет ли он выбраться из Айрон-Лейка.","recap":["Во время побега Декстер убивает Логана. Харрисон понимает, что отец нарушил собственный кодекс, и стреляет в него. Анджела отпускает Харрисона из города."]}
];
// Editorial markers by season:episode — category, spoiler-free note code and TVmaze episode ID.
const storyMarkers = {
  '1:1':['key','A',2211888],
  '1:2':['important','p',2211889],
  '1:4':['key','C',2211891],
  '1:5':['important','d',2211892],
  '1:6':['key','M',2211893],
  '1:8':['important','b',2211896],
  '1:9':['key','D',2211951],
  '1:10':['key','F',2211960]
};

const lessons = {
  'basic-ii-1':['הכאה בטוחה','A safe capture','חפשו כלי של השועל שאף כלי אחר לא שומר עליו. אם נגמרו התורות, מי שלקח יותר כלים מנצח.','Look for one of Fox’s pieces that has no defender. If turns run out, the side with more captures wins.','r'],
  'basic-ii-2':['מתכננים שתי הכאות','Plan your captures','בדקו מה השועל יכול לקחת בתור הבא. הפרש יכול לקפוץ מעל כלים ולאיים על שניים בבת אחת.','Check what Fox could capture next. Your knight can jump over pieces and threaten two at once.','n'],
  'basic-ii-3':['מרוץ לקצה','Race to the far edge','חייל שמגיע לקצה הרחוק זוכה להכתרה. חפשו דרך פנויה והסתכלו גם על החיילים של השועל.','A pawn promotes when it reaches the far edge. Find a clear path and watch Fox’s pawns too.','p'],
  'basic-ii-4':['קודם מגינים','Keep your king safe','אם המלך שלך בשח, חייבים להציל אותו. אחרי שהסכנה חלפה, חפשו מהלך שנותן שח לשועל.','If your king is in check, make it safe. Once the danger has passed, look for a move that checks Fox.','k'],
  'basic-ii-5':['בודקים לפני שלוקחים','Look before you capture','עכשיו אפשר לנצח בהכאות או במט. לפני שלוקחים כלי, בדקו שהמלך שלכם נשאר בטוח.','You can win by captures or by checkmate. Before you take a piece, make sure your king stays safe.','q'],
  rook:['צריח','The rook','הצריח נע בקווים ישרים, לאורך השורה או הטור. כלי אחר חוסם את הדרך.','The rook slides in a straight line, across or up and down. It stops at other pieces.','r'],
  bishop:['רץ','The bishop','הרץ נע באלכסון ונשאר תמיד על אותו צבע משבצת.','The bishop slides diagonally. It always stays on the same color square.','b'],
  knight:['פרש','The knight','הפרש קופץ שתי משבצות בכיוון אחד ואחת הצידה. הוא יכול לקפוץ מעל כלים.','The knight jumps two squares one way and one to the side. It can jump over other pieces.','n'],
  queen:['מלכה','The queen','המלכה יכולה להחליק בקו ישר או באלכסון, כל עוד הדרך פנויה.','The queen can slide straight or diagonally as long as her path is clear.','q'],
  pawn:['חייל','The pawn','חייל מתקדם משבצת אחת ישר על לוח האימון. הוא לא יכול ללכת אחורה.','On the practice board, a pawn moves one square straight ahead. It can’t move backward.','p'],
  'pawn-capture':['חייל לוקח באלכסון','Pawn captures','כשיש כלי יריב משבצת אחת קדימה באלכסון, החייל יכול לקחת אותו.','A pawn captures an enemy one square diagonally ahead.','p'],
  promotion:['הכתרה','Promotion','חייל שמגיע לשורה האחרונה הופך לכלי חדש. בחידות האלה הוא הופך למלכה.','When a pawn reaches the last rank, it becomes a new piece. In these puzzles it becomes a queen.','p'],
  check:['שח','Check','כשכלי מאיים לקחת את המלך, המלך בשח. בתור הבא חייבים להגן עליו.','When a piece attacks the king, the king is in check. The next move has to make the king safe.','k'],
  escape:['יוצאים משח','Getting out of check','אפשר להזיז את המלך, לחסום את האיום או לקחת את הכלי התוקף.','Move the king, block the attack, or capture the attacking piece.','k'],
  mate:['מט','Checkmate','אם המלך בשח ואין שום מהלך שמציל אותו, זה מט והמשחק מסתיים.','If the king is in check and no move can make it safe, that’s checkmate.','k'],
  fork:['מזלג','The fork','במהלך אחד, הפרש יכול לאיים על שני כלים. חפשו משבצת שממנה הוא תוקף את שניהם.','A knight can attack two pieces in one move. Find a square where it attacks both.','n'],
  pin:['ריתוק','The pin','כשכלי מסתיר את המלך מפני התקפה, אסור לו לזוז ולחשוף את המלך.','A piece is pinned when moving it would expose its king to an attack.','b'],
  backrank:['מט בשורה האחרונה','Back-rank mate','כשכלים חוסמים למלך את היציאה, צריח או מלכה יכולים לתת מט לאורך השורה.','When the king’s escape squares are blocked, a rook or queen can give mate along the back rank.','r'],
  'rooks-game':['אימון צריח','Rook practice','הפעם השועל מקבל תור אחרי כל מהלך שלך. קחו שני כלים כדי לנצח.','Fox gets a turn after each of yours. Capture two pieces to win.','r'],
  'bishops-game':['אימון רץ','Bishop practice','הרץ נשאר על צבע אחד. חפשו כלים על אותו צבע, ותכננו לאן לזוז אחרי ההכאה.','Your bishop stays on one color. Look for pieces on that color and plan where to go after a capture.','b'],
  'knights-game':['אימון פרש','Knight practice','בכל תור אפשר לקפוץ מעל כלים. חפשו קפיצה שמגיעה לכלי של השועל.','You can jump over pieces on each turn. Look for a jump that lands on one of Fox’s pieces.','n'],
  'queens-game':['אימון מלכה','Queen practice','המלכה חזקה, אבל גם היא יכולה להילכד. בדקו אם לשועל יש כלי ששומר על המשבצת.','The queen is powerful, but she can be captured too. Check whether Fox is guarding the destination.','q'],
  'pawns-game':['אימון חיילים','Pawn practice','התקדמו ישר וקחו באלכסון. הראשון שלוקח שני כלים מנצח.','Push straight and capture diagonally. The first side to capture two pieces wins.','p'],
  'promotion-game':['מרוץ הכתרה','Promotion race','חפשו את החייל הקרוב ביותר לקצה הרחוק. מי שמכתיר חייל ראשון מנצח.','Spot the pawn closest to the far edge. The first side to promote a pawn wins.','p'],
  'check-game':['משחק שח ראשון','First check game','לא צריך לתת מט כאן. מספיק לאיים על מלך השועל במהלך חוקי אחד.','You only need to give check here. Make a legal move that attacks Fox’s king.','r'],
  'escape-game':['משח להתקפה','From defense to attack','המלך שלך כבר בשח. קודם מגינים עליו, ורק אז מחפשים דרך לאיים על מלך השועל.','Your king starts in check. Make it safe first, then look for a way to check Fox’s king.','k'],
  'mate-game':['חימום למט','Checkmate warm-up','המלכה יכולה לסגור כמה משבצות בבת אחת. המלך שלך יכול לשמור עליה.','The queen can cover several squares at once. Your king can protect her.','q'],
  'fork-game':['מזלג במשחק','Forks in a game','אחרי מזלג, השועל יכול להציל כלי אחד. בתור הבא קחו את הכלי השני אם הוא עדיין חשוף.','After a fork, Fox can move one piece to safety. On your next turn, look for the other piece.','n'],
  'pin-game':['ריתוק במשחק','Pins in a game','הצריח מאיים לאורך הטור. בדקו איזה כלי לא יכול לזוז בלי לחשוף את המלך.','Your rook attacks along the file. See which piece can’t move without exposing the king.','r'],
  'big-board':['לוח גדול עם מעט כלים','A big board with few pieces','זה לוח שחמט מלא, אבל יש בו רק כמה כלים. קחו רגע ובדקו אילו משבצות סוגרות על המלך.','This is a full-size board with only a few pieces. Look at which squares box in the king.','q'],
  'boss-rook':['דו־קרב על לוח קטן','A tiny-board battle','במשחק הזה אין מלכים. השתמשו בצריח וברץ כדי לקחת את כל כלי השועל.','There are no kings in this game. Use the rook and bishop to capture all of Fox’s pieces.','r'],
  'boss-knight':['הנבחרת המלכותית','Royal squad','שמרו על המלכה שלכם. אפשר לנצח בלכידת מלכת השועל, גם אם נשארו לו כלים.','Protect your queen. You can win by capturing Fox’s queen even if other pieces remain.','q'],
  'boss-pawn':['מרוץ לקצה הלוח','The race to the edge','בדקו מי מהחיילים קרוב להכתרה. אפשר לנצח גם אם עדיין נשארו לשועל כלים.','Look for pawns close to promotion. You can win even with Fox’s other pieces still on the board.','p'],
  'boss-king':['מיני־שחמט עם מלכים','Mini-chess with kings','זה משחק מט אמיתי על לוח קטן. אם המלך שלך בשח, קודם מוציאים אותו מהסכנה.','This is real checkmate on a small board. If your king is in check, make it safe first.','k'],
  'boss-tricks':['משחק שחמט מלא','The full chess game','יש יותר כלים עכשיו. התחילו בהזזת חייל או פרש, והביטו על מה שהשועל מאיים בכל תור.','There are more pieces now. Open with a pawn or knight, and check what Fox is attacking each turn.','k'],
};

export function lessonText(id, language) {
  const index = language === 'en' ? 1 : 0;
  const lesson = lessons[id];
  return lesson && {title:lesson[index], body:lesson[index+2], piece:lesson[4]};
}

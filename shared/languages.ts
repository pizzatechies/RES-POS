// What cashiers and customers see, in five more languages. Anything missing here shows in English,
// and a shop can change any word in Settings, Words. Order: English | Kiswahili | French | Spanish | Portuguese | Arabic.
const TABLE = `
Till|Mauzo|Caisse|Caja|Caixa|الصندوق
Sales|Risiti|Ventes|Ventas|Vendas|المبيعات
Products|Bidhaa|Produits|Productos|Produtos|المنتجات
Stock|Hisa|Stock|Existencias|Estoque|المخزون
Customers|Wateja|Clients|Clientes|Clientes|العملاء
Cash-up|Funga hesabu|Clôture|Cierre de caja|Fecho de caixa|إقفال الصندوق
Reports|Ripoti|Rapports|Informes|Relatórios|التقارير
Settings|Mipangilio|Réglages|Ajustes|Definições|الإعدادات
Main menu|Menyu kuu|Menu principal|Menú principal|Menu principal|القائمة الرئيسية
Sign out|Ondoka|Se déconnecter|Salir|Sair|تسجيل الخروج
A manager needs to approve this.|Meneja anahitaji kuidhinisha hili.|Un responsable doit approuver.|Un encargado debe aprobarlo.|Um gerente precisa de aprovar.|يلزم موافقة المدير.
Someone else|Mtu mwingine|Quelqu’un d’autre|Otra persona|Outra pessoa|شخص آخر
Who is signing in?|Nani anaingia?|Qui se connecte ?|¿Quién entra?|Quem vai entrar?|من يسجّل الدخول؟
Set up Pizza RES-POS|Sanidi Pizza RES-POS|Configurer Pizza RES-POS|Configurar Pizza RES-POS|Configurar o Pizza RES-POS|إعداد Pizza RES-POS
Language|Lugha|Langue|Idioma|Idioma|اللغة
Is this the main computer for the shop?|Je, hii ndiyo kompyuta kuu ya duka?|Est-ce l’ordinateur principal du magasin ?|¿Es este el ordenador principal de la tienda?|Este é o computador principal da loja?|هل هذا هو الحاسوب الرئيسي للمتجر؟
Yes, this is the shop computer|Ndiyo, hii ni kompyuta ya duka|Oui, c’est l’ordinateur du magasin|Sí, es el ordenador de la tienda|Sim, é o computador da loja|نعم، هذا حاسوب المتجر
No, join a shop that is already set up|Hapana, jiunge na duka lililosanidiwa tayari|Non, rejoindre un magasin déjà configuré|No, unirse a una tienda ya configurada|Não, juntar-se a uma loja já configurada|لا، الانضمام إلى متجر تم إعداده
The shop computer keeps the products, stock and reports. It can also be a till.|Kompyuta ya duka huhifadhi bidhaa, hisa na ripoti. Inaweza pia kuuzia.|L’ordinateur du magasin garde les produits, le stock et les rapports. Il peut aussi servir de caisse.|El ordenador de la tienda guarda los productos, las existencias y los informes. También puede ser una caja.|O computador da loja guarda os produtos, o estoque e os relatórios. Também pode ser uma caixa.|يحفظ حاسوب المتجر المنتجات والمخزون والتقارير، ويمكن استخدامه أيضًا كصندوق.
Shop name|Jina la duka|Nom du magasin|Nombre de la tienda|Nome da loja|اسم المتجر
Country|Nchi|Pays|País|País|البلد
Currency|Sarafu|Devise|Moneda|Moeda|العملة
The KRA tax labels A to E are loaded for you. eTIMS is switched on later in Settings.|Aina za kodi za KRA A hadi E zimewekwa tayari. eTIMS huwashwa baadaye kwenye Mipangilio.|Les codes de taxe KRA A à E sont déjà chargés. eTIMS s’active plus tard dans Réglages.|Los códigos de impuesto KRA de A a E ya están cargados. eTIMS se activa después en Ajustes.|Os códigos de imposto KRA de A a E já estão carregados. O eTIMS ativa-se depois em Definições.|رموز ضرائب KRA من A إلى E جاهزة. يتم تشغيل eTIMS لاحقًا من الإعدادات.
Main sales tax|Kodi kuu ya mauzo|Taxe principale|Impuesto principal|Imposto principal|ضريبة المبيعات الرئيسية
Rate %|Kiwango %|Taux %|Tasa %|Taxa %|النسبة %
Leave empty if you charge no tax.|Acha wazi kama hutozi kodi.|Laissez vide si vous ne facturez pas de taxe.|Déjelo vacío si no cobra impuestos.|Deixe vazio se não cobra imposto.|اتركه فارغًا إذا كنت لا تفرض ضريبة.
Shelf prices already include tax|Bei za rafu tayari zina kodi|Les prix affichés comprennent la taxe|Los precios ya incluyen impuestos|Os preços já incluem imposto|الأسعار المعروضة تشمل الضريبة
Your name|Jina lako|Votre nom|Su nombre|O seu nome|اسمك
Choose a PIN|Chagua PIN|Choisissez un code PIN|Elija un PIN|Escolha um PIN|اختر رقمًا سريًا
4 to 8 digits. You sign in with it.|Tarakimu 4 hadi 8. Utaitumia kuingia.|4 à 8 chiffres. Il sert à vous connecter.|De 4 a 8 cifras. Lo usará para entrar.|4 a 8 dígitos. Serve para entrar.|من 4 إلى 8 أرقام. تستخدمه لتسجيل الدخول.
Add sample products to try it out|Weka bidhaa za mfano kujaribu|Ajouter des produits d’exemple pour essayer|Añadir productos de ejemplo para probar|Adicionar produtos de exemplo para experimentar|إضافة منتجات تجريبية
Back|Rudi|Retour|Atrás|Voltar|رجوع
Open the shop|Fungua duka|Ouvrir le magasin|Abrir la tienda|Abrir a loja|افتح المتجر
On the shop computer, open Settings, then Tills and phones, and choose Connect a till.|Kwenye kompyuta ya duka, fungua Mipangilio, kisha Kaunta na simu, na uchague Unganisha kaunta.|Sur l’ordinateur du magasin, ouvrez Réglages, puis Caisses et téléphones, et choisissez Connecter une caisse.|En el ordenador de la tienda, abra Ajustes, luego Cajas y teléfonos, y elija Conectar una caja.|No computador da loja, abra Definições, depois Caixas e telefones, e escolha Ligar uma caixa.|على حاسوب المتجر افتح الإعدادات ثم الصناديق والهواتف واختر توصيل صندوق.
Tills and phones|Kaunta na simu|Caisses et téléphones|Cajas y teléfonos|Caixas e telefones|الصناديق والهواتف
Connect a till|Unganisha kaunta|Connecter une caisse|Conectar una caja|Ligar uma caixa|توصيل صندوق
Address of the shop computer|Anwani ya kompyuta ya duka|Adresse de l’ordinateur du magasin|Dirección del ordenador de la tienda|Endereço do computador da loja|عنوان حاسوب المتجر
Code|Msimbo|Code|Código|Código|الرمز
Name for this till|Jina la kaunta hii|Nom de cette caisse|Nombre de esta caja|Nome desta caixa|اسم هذا الصندوق
Express lane|Kaunta ya haraka|Caisse rapide|Caja rápida|Caixa rápida|الصندوق السريع
Copying products|Inanakili bidhaa|Copie des produits|Copiando productos|A copiar produtos|جارٍ نسخ المنتجات
Join the shop|Jiunge na duka|Rejoindre le magasin|Unirse a la tienda|Juntar-se à loja|انضم إلى المتجر
none left in stock|imeisha|plus en stock|sin existencias|sem estoque|نفد من المخزون
Nothing found for|Hakuna kilichopatikana kwa|Rien trouvé pour|Nada encontrado para|Nada encontrado para|لا توجد نتائج لـ
Finish with this window first, then scan again.|Maliza na dirisha hili kwanza, kisha changanua tena.|Terminez d’abord avec cette fenêtre, puis scannez à nouveau.|Termine primero con esta ventana y vuelva a escanear.|Termine primeiro com esta janela e leia de novo.|أنهِ هذه النافذة أولاً ثم امسح مرة أخرى.
That was a barcode. Open the till to sell it.|Huo ulikuwa msimbo pau. Fungua kaunta ili kuiuza.|C’était un code-barres. Ouvrez la caisse pour le vendre.|Eso era un código de barras. Abra la caja para venderlo.|Isso era um código de barras. Abra a caixa para o vender.|كان ذلك باركود. افتح الصندوق لبيعه.
That item is not on this receipt, or all of it is already coming back.|Bidhaa hiyo haipo kwenye risiti hii, au yote tayari inarudishwa.|Cet article n’est pas sur ce reçu, ou il est déjà entièrement repris.|Ese artículo no está en este recibo o ya se devuelve todo.|Esse artigo não está neste recibo ou já está todo a ser devolvido.|هذا الصنف ليس في هذا الإيصال، أو أن كميته كلها مُرجعة بالفعل.
Scanner not connected|Kichanganuzi hakijaunganishwa|Lecteur non connecté|Lector no conectado|Leitor não ligado|القارئ غير متصل
Sale held|Mauzo yamesitishwa|Vente mise en attente|Venta en espera|Venda em espera|تم تعليق البيع
Customer|Mteja|Client|Cliente|Cliente|العميل
Discount|Punguzo|Remise|Descuento|Desconto|خصم
Hold sale|Sitisha mauzo|Mettre en attente|Poner en espera|Pôr em espera|تعليق البيع
Held sales|Yaliyositishwa|Ventes en attente|Ventas en espera|Vendas em espera|المبيعات المعلّقة
Refund|Rejesha pesa|Remboursement|Reembolso|Reembolso|استرداد
Open drawer|Fungua droo|Ouvrir le tiroir|Abrir cajón|Abrir gaveta|افتح الدرج
Cash in or out|Pesa ndani au nje|Entrée ou sortie d’argent|Entrada o salida de efectivo|Entrada ou saída de dinheiro|إيداع أو سحب نقدي
Clear sale|Futa mauzo|Effacer la vente|Borrar venta|Limpar venda|مسح البيع
Sale|Mauzo|Vente|Venta|Venda|البيع
Scan a barcode or type a name|Changanua msimbo au andika jina|Scannez un code-barres ou tapez un nom|Escanee un código o escriba un nombre|Leia um código ou escreva um nome|امسح الباركود أو اكتب الاسم
All|Zote|Tout|Todo|Tudo|الكل
That product is no longer sold.|Bidhaa hiyo haiuzwi tena.|Ce produit n’est plus vendu.|Ese producto ya no se vende.|Esse produto já não é vendido.|لم يعد هذا المنتج يُباع.
Any price|Bei yoyote|Prix libre|Precio libre|Preço livre|سعر مفتوح
None left|Imeisha|Épuisé|Agotado|Esgotado|نفد
No product matches that.|Hakuna bidhaa inayolingana.|Aucun produit ne correspond.|Ningún producto coincide.|Nenhum produto corresponde.|لا يوجد منتج مطابق.
There are no products yet.|Bado hakuna bidhaa.|Il n’y a pas encore de produits.|Todavía no hay productos.|Ainda não há produtos.|لا توجد منتجات بعد.
Add products|Ongeza bidhaa|Ajouter des produits|Añadir productos|Adicionar produtos|إضافة منتجات
Remove|Ondoa|Retirer|Quitar|Remover|إزالة
No customer|Hakuna mteja|Aucun client|Sin cliente|Sem cliente|بدون عميل
Add customer|Ongeza mteja|Ajouter un client|Añadir cliente|Adicionar cliente|إضافة عميل
Scan or tap a product to start.|Changanua au gusa bidhaa kuanza.|Scannez ou touchez un produit pour commencer.|Escanee o toque un producto para empezar.|Leia ou toque num produto para começar.|امسح منتجًا أو المسه للبدء.
Weight|Uzito|Poids|Peso|Peso|الوزن
One less|Punguza moja|Un de moins|Uno menos|Menos um|أقل بواحد
One more|Ongeza moja|Un de plus|Uno más|Mais um|أكثر بواحد
Quantity|Idadi|Quantité|Cantidad|Quantidade|الكمية
Price|Bei|Prix|Precio|Preço|السعر
Tax|Kodi|Taxe|Impuesto|Imposto|الضريبة
Total|Jumla|Total|Total|Total|الإجمالي
Discount on the whole sale|Punguzo la mauzo yote|Remise sur toute la vente|Descuento en toda la venta|Desconto em toda a venda|خصم على البيع بالكامل
Finish or hold the current sale before opening another.|Maliza au sitisha mauzo ya sasa kabla ya kufungua mengine.|Terminez ou mettez en attente la vente en cours avant d’en ouvrir une autre.|Termine o ponga en espera la venta actual antes de abrir otra.|Termine ou ponha em espera a venda atual antes de abrir outra.|أنهِ البيع الحالي أو علّقه قبل فتح بيع آخر.
Clear this sale?|Futa mauzo haya?|Effacer cette vente ?|¿Borrar esta venta?|Limpar esta venda?|هل تريد مسح هذا البيع؟
Every item will be removed.|Bidhaa zote zitaondolewa.|Tous les articles seront retirés.|Se quitarán todos los artículos.|Todos os artigos serão removidos.|ستتم إزالة كل الأصناف.
Keep it|Iache|La garder|Conservarla|Manter|الاحتفاظ به
Add to sale|Ongeza kwenye mauzo|Ajouter à la vente|Añadir a la venta|Adicionar à venda|أضف إلى البيع
Use this price|Tumia bei hii|Utiliser ce prix|Usar este precio|Usar este preço|استخدم هذا السعر
Percent|Asilimia|Pourcentage|Porcentaje|Percentagem|نسبة مئوية
Amount|Kiasi|Montant|Importe|Valor|المبلغ
Percent off|Asilimia ya punguzo|Pourcentage de remise|Porcentaje de descuento|Percentagem de desconto|نسبة الخصم
Amount off|Kiasi cha punguzo|Montant de la remise|Importe del descuento|Valor do desconto|مبلغ الخصم
Remove discount|Ondoa punguzo|Retirer la remise|Quitar descuento|Remover desconto|إزالة الخصم
Give discount|Toa punguzo|Accorder la remise|Aplicar descuento|Dar desconto|تطبيق الخصم
Points card, phone or name|Kadi ya pointi, simu au jina|Carte de points, téléphone ou nom|Tarjeta de puntos, teléfono o nombre|Cartão de pontos, telefone ou nome|بطاقة النقاط أو الهاتف أو الاسم
New customer|Mteja mpya|Nouveau client|Cliente nuevo|Novo cliente|عميل جديد
KRA PIN for the receipt|PIN ya KRA kwa risiti|PIN KRA pour le reçu|PIN de KRA para el recibo|PIN da KRA para o recibo|رقم KRA للإيصال
Only if the customer asks for it.|Iwapo mteja ataomba tu.|Seulement si le client le demande.|Solo si el cliente lo pide.|Só se o cliente pedir.|فقط إذا طلب العميل ذلك.
Use PIN|Tumia PIN|Utiliser le PIN|Usar PIN|Usar PIN|استخدم الرقم
Take payment|Pokea malipo|Encaisser|Cobrar|Receber pagamento|استلام الدفع
Left to pay|Imebaki kulipwa|Reste à payer|Falta por pagar|Falta pagar|المتبقي للدفع
To pay|Ya kulipa|À payer|A pagar|A pagar|المطلوب دفعه
Payment type|Aina ya malipo|Moyen de paiement|Forma de pago|Forma de pagamento|طريقة الدفع
worth|zenye thamani ya|d’une valeur de|por valor de|no valor de|بقيمة
owes|anadaiwa|doit|debe|deve|مدين بـ
Credit limit|Kikomo cha deni|Limite de crédit|Límite de crédito|Limite de crédito|حد الائتمان
Cash received|Pesa iliyopokelewa|Espèces reçues|Efectivo recibido|Dinheiro recebido|النقد المستلم
That looks like a barcode, not cash. Type the cash you received.|Hiyo inaonekana kuwa msimbo wa bidhaa, si pesa. Andika pesa uliyopokea.|Cela ressemble à un code-barres, pas à des espèces. Tapez le montant reçu.|Eso parece un código de barras, no efectivo. Escriba el efectivo recibido.|Isso parece um código de barras, não dinheiro. Escreva o valor recebido.|يبدو هذا باركود وليس نقدًا. اكتب النقد المستلم.
Payment code|Msimbo wa malipo|Code du paiement|Código de pago|Código do pagamento|رمز الدفع
For example the M-Pesa code. You can leave it empty.|Kwa mfano msimbo wa M-Pesa. Unaweza kuacha wazi.|Par exemple le code M-Pesa. Vous pouvez le laisser vide.|Por ejemplo, el código de M-Pesa. Puede dejarlo vacío.|Por exemplo, o código M-Pesa. Pode deixar vazio.|مثل رمز M-Pesa. يمكنك تركه فارغًا.
Change|Chenji|Monnaie|Cambio|Troco|الباقي
Working|Inafanya kazi|En cours|Procesando|A processar|جارٍ العمل
Finish sale|Maliza mauzo|Terminer la vente|Terminar venta|Terminar venda|إنهاء البيع
Take|Pokea|Encaisser|Cobrar|Receber|استلم
Refund done|Pesa zimerejeshwa|Remboursement effectué|Reembolso hecho|Reembolso feito|تم الاسترداد
Sale done|Mauzo yamekamilika|Vente terminée|Venta terminada|Venda concluída|تم البيع
Give back|Rudisha|À rendre|Devolver|Devolver|المبلغ المُعاد
KRA has not signed this receipt yet, so it cannot be given to the customer. Trying again every few seconds.|KRA bado haijasaini risiti hii, kwa hivyo haiwezi kupewa mteja. Inajaribu tena kila sekunde chache.|KRA n’a pas encore signé ce reçu, il ne peut donc pas être remis au client. Nouvel essai toutes les quelques secondes.|KRA aún no ha firmado este recibo, así que no se puede entregar al cliente. Se reintenta cada pocos segundos.|A KRA ainda não assinou este recibo, por isso não pode ser entregue ao cliente. Nova tentativa a cada poucos segundos.|لم توقّع KRA هذا الإيصال بعد، لذا لا يمكن تسليمه للعميل. تتم إعادة المحاولة كل بضع ثوانٍ.
KRA is not answering. An order slip is given now, and the tax receipt can be printed from Sales once KRA signs it.|KRA haijibu. Hati ya oda inatolewa sasa, na risiti ya kodi inaweza kuchapishwa kwenye Risiti KRA ikishaisaini.|KRA ne répond pas. Un bon de commande est remis maintenant, et le reçu fiscal pourra être imprimé depuis Ventes une fois signé.|KRA no responde. Ahora se entrega un comprobante de pedido, y el recibo fiscal podrá imprimirse desde Ventas cuando KRA lo firme.|A KRA não responde. É entregue agora um talão de pedido, e o recibo fiscal pode ser impresso em Vendas quando a KRA o assinar.|لا تستجيب KRA. يُسلَّم الآن إيصال طلب، ويمكن طباعة الإيصال الضريبي من المبيعات بعد توقيعه.
Done|Tayari|Terminé|Listo|Concluído|تم
Next customer|Mteja anayefuata|Client suivant|Siguiente cliente|Próximo cliente|العميل التالي
Print|Chapisha|Imprimer|Imprimir|Imprimir|طباعة
Open the till|Fungua kaunta|Ouvrir la caisse|Abrir la caja|Abrir a caixa|افتح الصندوق
Cash in the drawer now|Pesa zilizo kwenye droo sasa|Espèces dans le tiroir|Efectivo en el cajón ahora|Dinheiro na gaveta agora|النقد في الدرج الآن
Count the change you are starting with.|Hesabu chenji unayoanza nayo.|Comptez le fond de caisse de départ.|Cuente el cambio con el que empieza.|Conte o troco com que começa.|احسب الفكة التي تبدأ بها.
Saved|Imehifadhiwa|Enregistré|Guardado|Guardado|تم الحفظ
Taking cash out|Kutoa pesa|Sortie d’argent|Sacar efectivo|Retirar dinheiro|سحب نقد
Putting cash in|Kuweka pesa|Entrée d’argent|Ingresar efectivo|Colocar dinheiro|إيداع نقد
What for?|Kwa ajili ya nini?|Pour quoi ?|¿Para qué?|Para quê?|لأي غرض؟
Save|Hifadhi|Enregistrer|Guardar|Guardar|حفظ
Z report|Ripoti ya Z|Rapport Z|Informe Z|Relatório Z|تقرير Z
X report|Ripoti ya X|Rapport X|Informe X|Relatório X|تقرير X
Opened by|Imefunguliwa na|Ouverte par|Abierta por|Aberta por|فتحه
Opened|Imefunguliwa|Ouverte|Abierta|Aberta|وقت الفتح
Closed|Imefungwa|Fermée|Cerrada|Fechada|وقت الإغلاق
Printed|Imechapishwa|Imprimé|Impreso|Impresso|وقت الطباعة
Refunds|Pesa zilizorejeshwa|Remboursements|Reembolsos|Reembolsos|المبالغ المستردة
Net sales|Mauzo halisi|Ventes nettes|Ventas netas|Vendas líquidas|صافي المبيعات
Discounts|Mapunguzo|Remises|Descuentos|Descontos|الخصومات
Items sold|Bidhaa zilizouzwa|Articles vendus|Artículos vendidos|Artigos vendidos|الأصناف المباعة
Copies printed|Nakala zilizochapishwa|Copies imprimées|Copias impresas|Cópias impressas|النسخ المطبوعة
Payments|Malipo|Paiements|Pagos|Pagamentos|المدفوعات
Rate|Kiwango|Taux|Tasa|Taxa|النسبة
Before tax|Kabla ya kodi|Hors taxe|Antes de impuestos|Antes do imposto|قبل الضريبة
Categories|Aina|Catégories|Categorías|Categorias|الفئات
Cash drawer|Droo ya pesa|Tiroir-caisse|Cajón de efectivo|Gaveta de dinheiro|درج النقود
Opening cash|Pesa za kuanzia|Fond de caisse|Efectivo inicial|Fundo de caixa|النقد الافتتاحي
Should be in the drawer|Zinazopaswa kuwa kwenye droo|Attendu dans le tiroir|Debería haber en el cajón|Deveria estar na gaveta|المفترض في الدرج
Counted|Zilizohesabiwa|Compté|Contado|Contado|المعدود
Difference|Tofauti|Écart|Diferencia|Diferença|الفرق
The till is closed. Open it to start selling.|Kaunta imefungwa. Ifungue kuanza kuuza.|La caisse est fermée. Ouvrez-la pour commencer à vendre.|La caja está cerrada. Ábrala para empezar a vender.|A caixa está fechada. Abra-a para começar a vender.|الصندوق مغلق. افتحه لبدء البيع.
Cash you counted|Pesa ulizohesabu|Espèces comptées|Efectivo contado|Dinheiro contado|النقد الذي عددته
The drawer is exactly right.|Droo iko sawa kabisa.|Le tiroir est juste.|El cajón cuadra.|A gaveta está certa.|الدرج مطابق تمامًا.
Short by|Pungufu ya|Il manque|Faltan|Faltam|ناقص بمقدار
Over by|Zaidi ya|Excédent de|Sobran|Sobram|زائد بمقدار
Close the till and print the Z report|Funga kaunta na uchapishe ripoti ya Z|Fermer la caisse et imprimer le rapport Z|Cerrar la caja e imprimir el informe Z|Fechar a caixa e imprimir o relatório Z|إغلاق الصندوق وطباعة تقرير Z
Earlier cash-ups|Hesabu zilizopita|Clôtures précédentes|Cierres anteriores|Fechos anteriores|الإقفالات السابقة
Open|Wazi|Ouverte|Abierta|Aberta|مفتوح
Close|Funga|Fermer|Cerrar|Fechar|إغلاق
digits entered|tarakimu zimeingizwa|chiffres saisis|cifras introducidas|dígitos introduzidos|أرقام مُدخلة
Continue|Endelea|Continuer|Continuar|Continuar|متابعة
Try again|Jaribu tena|Réessayer|Reintentar|Tentar de novo|حاول مرة أخرى
Powered by|Imewezeshwa na|Propulsé par|Desarrollado por|Desenvolvido por|بدعم من
Shop computer is off. Sales are saved here|Kompyuta ya duka imezimwa. Mauzo yanahifadhiwa hapa|L’ordinateur du magasin est éteint. Les ventes sont gardées ici|El ordenador de la tienda está apagado. Las ventas se guardan aquí|O computador da loja está desligado. As vendas ficam guardadas aqui|حاسوب المتجر متوقف. تُحفظ المبيعات هنا
Connected to the shop computer|Imeunganishwa na kompyuta ya duka|Connecté à l’ordinateur du magasin|Conectado al ordenador de la tienda|Ligado ao computador da loja|متصل بحاسوب المتجر
KRA refused|KRA imekataa|Refusé par KRA|Rechazado por KRA|Recusado pela KRA|رفضته KRA
Waiting for KRA|Inasubiri KRA|En attente de KRA|Esperando a KRA|À espera da KRA|بانتظار KRA
eTIMS ready|eTIMS iko tayari|eTIMS prêt|eTIMS listo|eTIMS pronto|eTIMS جاهز
Importing|Inaingiza|Importation|Importando|A importar|جارٍ الاستيراد
Backup failed|Hifadhi rudufu imeshindwa|Échec de la sauvegarde|Falló la copia de seguridad|A cópia de segurança falhou|فشل النسخ الاحتياطي
Tax number|Nambari ya kodi|Numéro fiscal|Número fiscal|Número fiscal|الرقم الضريبي
Order slip|Hati ya oda|Bon de commande|Comprobante de pedido|Talão de pedido|إيصال طلب
Credit note|Hati ya marejesho|Avoir|Nota de crédito|Nota de crédito|إشعار دائن
Tax invoice|Ankara ya kodi|Facture fiscale|Factura fiscal|Fatura fiscal|فاتورة ضريبية
Receipt|Risiti|Reçu|Recibo|Recibo|إيصال
Refund of|Marejesho ya|Remboursement de|Reembolso de|Reembolso de|استرداد للإيصال
Buyer PIN|PIN ya mnunuzi|PIN de l’acheteur|PIN del comprador|PIN do comprador|رقم المشتري
Total before discount|Jumla kabla ya punguzo|Total avant remise|Total antes del descuento|Total antes do desconto|الإجمالي قبل الخصم
Rounding|Kukadiria|Arrondi|Redondeo|Arredondamento|التقريب
Number of items|Idadi ya bidhaa|Nombre d’articles|Número de artículos|Número de artigos|عدد الأصناف
Points on this receipt|Pointi za risiti hii|Points sur ce reçu|Puntos en este recibo|Pontos neste recibo|نقاط هذا الإيصال
Points balance|Salio la pointi|Solde de points|Saldo de puntos|Saldo de pontos|رصيد النقاط
Served by|Umehudumiwa na|Servi par|Atendido por|Atendido por|خدمك
Receipt number|Nambari ya risiti|Numéro du reçu|Número de recibo|Número do recibo|رقم الإيصال
Scan the code on the receipt or type its number.|Changanua msimbo kwenye risiti au andika nambari yake.|Scannez le code du reçu ou tapez son numéro.|Escanee el código del recibo o escriba su número.|Leia o código do recibo ou escreva o número.|امسح الرمز على الإيصال أو اكتب رقمه.
Find the sale|Tafuta mauzo|Trouver la vente|Buscar la venta|Procurar a venda|ابحث عن البيع
Product|Bidhaa|Produit|Producto|Produto|المنتج
Bought|Zilizonunuliwa|Acheté|Comprado|Comprado|المُشترى
Coming back|Zinazorudishwa|Retourné|Devuelto|Devolvido|المُرتجع
already refunded|zimesharejeshwa|déjà remboursé|ya reembolsado|já reembolsado|تم استرداده
Everything is coming back|Kila kitu kinarudishwa|Tout est retourné|Se devuelve todo|Tudo é devolvido|إرجاع الكل
KRA allows one credit note for each receipt, so include everything that is coming back.|KRA inaruhusu hati moja ya marejesho kwa kila risiti, kwa hivyo jumuisha kila kinachorudishwa.|KRA autorise un seul avoir par reçu, incluez donc tout ce qui est retourné.|KRA permite una sola nota de crédito por recibo, así que incluya todo lo que se devuelve.|A KRA permite uma nota de crédito por recibo, por isso inclua tudo o que é devolvido.|تسمح KRA بإشعار دائن واحد لكل إيصال، لذا أدرج كل ما يُرجع.
Reason|Sababu|Motif|Motivo|Motivo|السبب
Note|Maelezo|Note|Nota|Nota|ملاحظة
Give the money back by|Rudisha pesa kwa|Rembourser par|Devolver el dinero por|Devolver o dinheiro por|إعادة المبلغ عبر
Put the goods back in stock|Rudisha bidhaa kwenye hisa|Remettre les articles en stock|Devolver los artículos a existencias|Repor os artigos no estoque|إعادة البضاعة إلى المخزون
Leave this off for damaged or spoiled goods.|Usiweke alama kwa bidhaa zilizoharibika.|Ne cochez pas pour des articles abîmés.|No lo marque si están dañados o estropeados.|Não marque se estiverem danificados ou estragados.|لا تفعّل ذلك للبضاعة التالفة.
Cash|Pesa taslimu|Espèces|Efectivo|Dinheiro|نقدًا
Mobile money|Pesa za simu|Paiement mobile|Dinero móvil|Dinheiro móvel|دفع بالهاتف
Card|Kadi|Carte|Tarjeta|Cartão|بطاقة
On account|Kwa deni|En compte|A cuenta|A crédito|على الحساب
Points|Pointi|Points|Puntos|Pontos|نقاط
Thank you for shopping with us|Asante kwa kununua kwetu|Merci de votre visite|Gracias por su compra|Obrigado pela sua compra|شكرًا لتسوقكم معنا
Cancel|Ghairi|Annuler|Cancelar|Cancelar|إلغاء
Shop|Duka|Magasin|Tienda|Loja|المتجر
Look|Mwonekano|Apparence|Aspecto|Aparência|المظهر
Save changes|Hifadhi mabadiliko|Enregistrer|Guardar cambios|Guardar alterações|حفظ التغييرات
Undo|Tendua|Annuler|Deshacer|Desfazer|تراجع
`;
const ORDER = ['sw', 'fr', 'es', 'pt', 'ar'];
export const PACKS: Record<string, Record<string, string>> = Object.fromEntries(ORDER.map((l) => [l, {}]));
for (const line of TABLE.trim().split('\n')) { const [en, ...rest] = line.split('|'); rest.forEach((v, i) => { PACKS[ORDER[i]][en] = v; }); }

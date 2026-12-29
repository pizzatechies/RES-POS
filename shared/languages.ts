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
Tables|Meza|Tables|Mesas|Mesas|الطاولات
Table|Meza|Table|Mesa|Mesa|طاولة
Kitchen|Jikoni|Cuisine|Cocina|Cozinha|المطبخ
Order|Oda|Commande|Pedido|Pedido|طلب
Bill|Bili|Addition|Cuenta|Conta|الفاتورة
Menu|Menyu|Carte|Menú|Menu|القائمة
More|Zaidi|Plus|Más|Mais|المزيد
Pay|Lipa|Payer|Cobrar|Pagar|الدفع
Paid|Imelipwa|Payé|Pagado|Pago|مدفوع
Paying|Inalipwa|Paiement en cours|Pagando|A pagar|قيد الدفع
Partly paid|Imelipwa kiasi|Payé en partie|Pagado en parte|Pago em parte|مدفوع جزئيًا
Already paid|Tayari imelipwa|Déjà payé|Ya pagado|Já pago|تم الدفع مسبقًا
Paid, cooking|Imelipwa, inapikwa|Payé, en préparation|Pagado, en cocina|Pago, a preparar|مدفوع، قيد الطهي
Paid. The food still has to go out.|Imelipwa. Chakula bado hakijatolewa.|Payé. Il reste à servir les plats.|Pagado. Falta entregar la comida.|Pago. Falta entregar a comida.|تم الدفع. لم يُسلَّم الطعام بعد.
Eat here|Kula hapa|Sur place|Comer aquí|Comer aqui|تناول هنا
Takeaway|Ya kubeba|À emporter|Para llevar|Para levar|طلب خارجي
Takeaway and delivery|Ya kubeba na kupelekewa|À emporter et livraison|Para llevar y a domicilio|Para levar e entregas|الطلبات الخارجية والتوصيل
New takeaway|Oda mpya ya kubeba|Nouvelle commande à emporter|Nuevo para llevar|Novo para levar|طلب خارجي جديد
New delivery|Oda mpya ya kupeleka|Nouvelle livraison|Nuevo a domicilio|Nova entrega|طلب توصيل جديد
Orders to collect or deliver show here.|Oda za kuchukuliwa au kupelekwa huonekana hapa.|Les commandes à retirer ou à livrer s’affichent ici.|Aquí aparecen los pedidos para recoger o entregar.|Os pedidos para levantar ou entregar aparecem aqui.|تظهر هنا طلبات الاستلام والتوصيل.
Out for delivery|Inapelekwa|En livraison|En camino|A caminho|خرج للتوصيل
Handed over|Imekabidhiwa|Remis|Entregado|Entregue|تم التسليم
Name to call|Jina la kuita|Nom à appeler|Nombre para llamar|Nome para chamar|اسم للنداء
Where to?|Wapi?|Où livrer ?|¿Adónde?|Para onde?|إلى أين؟
Start the order|Anza oda|Commencer la commande|Empezar el pedido|Começar o pedido|بدء الطلب
How many guests?|Wageni wangapi?|Combien de personnes ?|¿Cuántos clientes?|Quantos clientes?|كم عدد الضيوف؟
How many people?|Watu wangapi?|Combien de personnes ?|¿Cuántas personas?|Quantas pessoas?|كم شخصًا؟
How many?|Ngapi?|Combien ?|¿Cuántos?|Quantos?|كم؟
Guests|Wageni|Convives|Clientes|Clientes|الضيوف
guests|wageni|convives|clientes|clientes|ضيوف
More guests|Wageni zaidi|Plus de convives|Más clientes|Mais clientes|ضيوف أكثر
seats|viti|places|sillas|lugares|مقاعد
free|wazi|libre|libre|livre|شاغرة
taken|imechukuliwa|occupée|ocupada|ocupada|مشغولة
min|dak|min|min|min|د
There are no tables yet.|Bado hakuna meza.|Il n’y a pas encore de tables.|Todavía no hay mesas.|Ainda não há mesas.|لا توجد طاولات بعد.
Back to the tables|Rudi kwenye meza|Retour aux tables|Volver a las mesas|Voltar às mesas|العودة إلى الطاولات
Back to the orders|Rudi kwenye oda|Retour aux commandes|Volver a los pedidos|Voltar aos pedidos|العودة إلى الطلبات
Just opened|Imefunguliwa sasa|Vient d’ouvrir|Recién abierta|Aberta agora|فُتحت الآن
Not sent yet|Bado haijatumwa|Pas encore envoyé|Sin enviar|Por enviar|لم يُرسل بعد
In the kitchen|Iko jikoni|En cuisine|En cocina|Na cozinha|في المطبخ
Cooking|Inapikwa|En préparation|Cocinando|A preparar|قيد الطهي
Food ready|Chakula tayari|Plats prêts|Comida lista|Comida pronta|الطعام جاهز
Ready|Tayari|Prêt|Listo|Pronto|جاهز
ready|tayari|prêt|listo|pronto|جاهز
Served|Imeletwa|Servi|Servido|Servido|قُدِّم
Eating|Wanakula|À table|Comiendo|A comer|يتناولون الطعام
Food is on the table|Chakula kiko mezani|Les plats sont servis|La comida está en la mesa|A comida está na mesa|الطعام على الطاولة
Tap a dish to add it.|Gusa chakula ili kukiongeza.|Touchez un plat pour l’ajouter.|Toque un plato para añadirlo.|Toque num prato para o adicionar.|المس طبقًا لإضافته.
Add to the order|Ongeza kwenye oda|Ajouter à la commande|Añadir al pedido|Adicionar ao pedido|أضف إلى الطلب
Tell the kitchen|Ambia jikoni|Dire à la cuisine|Avisar a la cocina|Avisar a cozinha|أخبر المطبخ
Note for the kitchen|Ujumbe kwa jikoni|Note pour la cuisine|Nota para la cocina|Nota para a cozinha|ملاحظة للمطبخ
If wanted|Ukitaka|Facultatif|Opcional|Opcional|اختياري
Up to|Hadi|Jusqu’à|Hasta|Até|حتى
No onions|Bila vitunguu|Sans oignons|Sin cebolla|Sem cebola|بدون بصل
No salt|Bila chumvi|Sans sel|Sin sal|Sem sal|بدون ملح
Extra spicy|Pilipili zaidi|Très épicé|Muy picante|Muito picante|حار جدًا
Not spicy|Bila pilipili|Pas épicé|Sin picante|Sem picante|غير حار
Allergy|Mzio|Allergie|Alergia|Alergia|حساسية
Send to the kitchen|Tuma jikoni|Envoyer en cuisine|Enviar a cocina|Enviar à cozinha|أرسل إلى المطبخ
Sent to the kitchen|Imetumwa jikoni|Envoyé en cuisine|Enviado a cocina|Enviado à cozinha|أُرسل إلى المطبخ
The shop computer is off, so the kitchen has not seen this order. Tell them yourself.|Kompyuta ya duka imezimwa, kwa hiyo jikoni hawajaona oda hii. Waambie mwenyewe.|L’ordinateur principal est éteint : la cuisine n’a pas vu cette commande. Prévenez-la vous-même.|El ordenador principal está apagado y la cocina no ha visto este pedido. Avísele usted.|O computador principal está desligado e a cozinha não viu este pedido. Avise-a.|حاسوب المتجر مطفأ، لذلك لم يرَ المطبخ هذا الطلب. أخبرهم بنفسك.
Print the bill|Chapisha bili|Imprimer l’addition|Imprimir la cuenta|Imprimir a conta|طباعة الفاتورة
Print this bill|Chapisha bili hii|Imprimer cette addition|Imprimir esta cuenta|Imprimir esta conta|طباعة هذه الفاتورة
Bill printed|Bili imechapishwa|Addition imprimée|Cuenta impresa|Conta impressa|طُبعت الفاتورة
This is not a receipt|Hii si risiti|Ceci n’est pas un reçu|Esto no es un recibo|Isto não é um recibo|هذا ليس إيصالًا
Split the bill|Gawa bili|Partager l’addition|Dividir la cuenta|Dividir a conta|تقسيم الفاتورة
By what they had|Kwa walichokula|Selon les plats|Según lo consumido|Pelo que consumiram|حسب ما طلبوه
Evenly|Sawa kwa sawa|À parts égales|A partes iguales|Em partes iguais|بالتساوي
Choose what this guest pays for. The rest stays on the order.|Chagua anacholipia mgeni huyu. Kinachobaki hukaa kwenye oda.|Choisissez ce que ce convive paie. Le reste demeure sur la commande.|Elija lo que paga este cliente. El resto sigue en el pedido.|Escolha o que este cliente paga. O resto fica no pedido.|اختر ما سيدفعه هذا الضيف. يبقى الباقي في الطلب.
Chosen|Imechaguliwa|Choisi|Elegido|Escolhido|مختار
each. Everyone pays on one receipt, in any way they like.|kila mmoja. Wote hulipa kwenye risiti moja, kwa njia wanayotaka.|chacun. Tout le monde paie sur un seul reçu, comme il le souhaite.|cada uno. Todos pagan en un solo recibo, como prefieran.|cada um. Todos pagam num só recibo, como quiserem.|لكل شخص. يدفع الجميع على إيصال واحد وبأي طريقة يريدونها.
Start with the first person|Anza na mtu wa kwanza|Commencer par la première personne|Empezar por la primera persona|Começar pela primeira pessoa|ابدأ بالشخص الأول
Person|Mtu|Personne|Persona|Pessoa|شخص
payment|malipo|paiement|pago|pagamento|الدفع
Tip|Bakshishi|Pourboire|Propina|Gorjeta|إكرامية
Tips|Bakshishi|Pourboires|Propinas|Gorjetas|الإكراميات
No tip|Bila bakshishi|Sans pourboire|Sin propina|Sem gorjeta|بدون إكرامية
Another amount|Kiasi kingine|Autre montant|Otro importe|Outro valor|مبلغ آخر
with the tip|pamoja na bakshishi|avec le pourboire|con la propina|com a gorjeta|مع الإكرامية
Service charge|Ada ya huduma|Service|Cargo por servicio|Taxa de serviço|رسوم الخدمة
Waiter|Mhudumu|Serveur|Camarero|Empregado de mesa|النادل
Move to another table|Hamisha meza nyingine|Changer de table|Cambiar de mesa|Mudar de mesa|نقل إلى طاولة أخرى
Move to which table?|Hamisha meza ipi?|Vers quelle table ?|¿A qué mesa?|Para que mesa?|إلى أي طاولة؟
Put together with another order|Unganisha na oda nyingine|Réunir avec une autre commande|Juntar con otro pedido|Juntar a outro pedido|دمج مع طلب آخر
Put together with which order?|Unganisha na oda ipi?|Avec quelle commande ?|¿Con qué pedido?|Com que pedido?|الدمج مع أي طلب؟
There is no other open order.|Hakuna oda nyingine iliyo wazi.|Aucune autre commande ouverte.|No hay otro pedido abierto.|Não há outro pedido aberto.|لا يوجد طلب مفتوح آخر.
Discount on the whole order|Punguzo kwa oda yote|Remise sur toute la commande|Descuento en todo el pedido|Desconto em todo o pedido|خصم على الطلب كله
Cancel the order|Ghairi oda|Annuler la commande|Cancelar el pedido|Cancelar o pedido|إلغاء الطلب
Cancel the whole order?|Ughairi oda yote?|Annuler toute la commande ?|¿Cancelar todo el pedido?|Cancelar todo o pedido?|إلغاء الطلب بالكامل؟
Cancel this|Ghairi hii|Annuler ceci|Cancelar esto|Cancelar isto|إلغاء هذا
Cancelled|Imeghairiwa|Annulé|Cancelado|Cancelado|ملغى
cancelled|imeghairiwa|annulé|cancelado|cancelado|ملغى
Order cancelled|Oda imeghairiwa|Commande annulée|Pedido cancelado|Pedido cancelado|أُلغي الطلب
Cancelled, do not make|Imeghairiwa, usipike|Annulé, ne pas préparer|Cancelado, no preparar|Cancelado, não preparar|ملغى، لا تحضّره
Why?|Kwa nini?|Pourquoi ?|¿Por qué?|Porquê?|لماذا؟
It was already made|Ilikuwa tayari imepikwa|C’était déjà préparé|Ya estaba hecho|Já estava feito|تم تحضيره بالفعل
Say why this is being cancelled.|Eleza kwa nini inaghairiwa.|Indiquez la raison de l’annulation.|Indique por qué se cancela.|Indique o motivo do cancelamento.|اذكر سبب الإلغاء.
Station|Kituo|Poste|Puesto|Posto|المحطة
to make|za kupika|à préparer|por hacer|por fazer|للتحضير
Sound is on|Sauti imewashwa|Son activé|Sonido activado|Som ligado|الصوت مفعّل
Sound is off|Sauti imezimwa|Son coupé|Sonido apagado|Som desligado|الصوت متوقف
Just finished|Zilizokamilika sasa|Terminés à l’instant|Recién terminados|Terminados agora|انتهت للتو
Nothing was finished lately.|Hakuna kilichokamilika hivi karibuni.|Rien n’a été terminé récemment.|No se ha terminado nada hace poco.|Nada foi terminado há pouco.|لم يكتمل شيء مؤخرًا.
Nothing to make right now.|Hakuna cha kupika sasa.|Rien à préparer pour le moment.|Nada que preparar ahora.|Nada a preparar agora.|لا شيء للتحضير الآن.
New orders appear here by themselves.|Oda mpya huonekana hapa zenyewe.|Les nouvelles commandes apparaissent ici toutes seules.|Los pedidos nuevos aparecen aquí solos.|Os novos pedidos aparecem aqui sozinhos.|تظهر الطلبات الجديدة هنا تلقائيًا.
Put back|Rudisha|Remettre|Devolver|Repor|إعادة
put back|imerudishwa|remis|devuelto|reposto|أُعيد
Seen|Nimeona|Vu|Visto|Visto|تمت المشاهدة
New note|Ujumbe mpya|Nouvelle note|Nota nueva|Nova nota|ملاحظة جديدة
is now|sasa ni|devient|ahora es|agora é|أصبح
A manager approves this.|Meneja anaidhinisha hili.|Un responsable approuve ceci.|Un encargado lo aprueba.|Um gerente aprova isto.|يوافق المدير على هذا.
Leave this off for food that was cooked.|Usiwashe hii kwa chakula kilichopikwa.|Laissez décoché pour un plat déjà cuisiné.|Déjelo sin marcar si la comida ya se cocinó.|Deixe desligado para comida já feita.|اتركه غير محدد للطعام المطهو.
There is nothing to pay on this order.|Hakuna cha kulipa kwenye oda hii.|Rien à payer sur cette commande.|No hay nada que pagar en este pedido.|Não há nada a pagar neste pedido.|لا يوجد ما يُدفع في هذا الطلب.
This order is already closed.|Oda hii tayari imefungwa.|Cette commande est déjà fermée.|Este pedido ya está cerrado.|Este pedido já está fechado.|هذا الطلب مغلق بالفعل.
This order is finished.|Oda hii imekamilika.|Cette commande est terminée.|Este pedido ha terminado.|Este pedido terminou.|اكتمل هذا الطلب.
That order no longer exists.|Oda hiyo haipo tena.|Cette commande n’existe plus.|Ese pedido ya no existe.|Esse pedido já não existe.|لم يعد هذا الطلب موجودًا.
That table is no longer on the floor plan.|Meza hiyo haipo tena kwenye mpango.|Cette table n’est plus sur le plan.|Esa mesa ya no está en el plano.|Essa mesa já não está na planta.|لم تعد هذه الطاولة في المخطط.
One of those items is already paid or cancelled.|Kimoja kati ya hivyo tayari kimelipwa au kughairiwa.|Un de ces articles est déjà payé ou annulé.|Uno de esos artículos ya está pagado o cancelado.|Um desses artigos já está pago ou cancelado.|أحد هذه الأصناف مدفوع أو ملغى بالفعل.
The kitchen already has this item. Cancel it and add a new one.|Jikoni tayari wana oda hii. Ighairi na uongeze nyingine.|La cuisine a déjà cet article. Annulez-le et ajoutez-en un autre.|La cocina ya tiene este plato. Cancélelo y añada otro.|A cozinha já tem este artigo. Cancele-o e adicione outro.|هذا الصنف في المطبخ بالفعل. ألغِه وأضف صنفًا جديدًا.
This covers the bill but not the whole tip. Change one of them.|Hii inatosha bili lakini si bakshishi yote. Badilisha moja.|Cela couvre l’addition mais pas tout le pourboire. Modifiez l’un des deux.|Cubre la cuenta pero no toda la propina. Cambie una de las dos.|Isto cobre a conta mas não toda a gorjeta. Altere um dos valores.|هذا يغطي الفاتورة وليس الإكرامية كلها. غيّر أحدهما.
A tip cannot be paid this way.|Bakshishi haiwezi kulipwa kwa njia hii.|Un pourboire ne peut pas être payé ainsi.|La propina no se puede pagar así.|A gorjeta não pode ser paga assim.|لا يمكن دفع الإكرامية بهذه الطريقة.
What kind of business is it? You can change this later.|Ni biashara ya aina gani? Unaweza kubadilisha baadaye.|Quel type de commerce est-ce ? Vous pourrez le changer plus tard.|¿Qué tipo de negocio es? Podrá cambiarlo después.|Que tipo de negócio é? Pode mudar isto depois.|ما نوع النشاط؟ يمكنك تغييره لاحقًا.
Name of the restaurant|Jina la mkahawa|Nom du restaurant|Nombre del restaurante|Nome do restaurante|اسم المطعم
Open the restaurant|Fungua mkahawa|Ouvrir le restaurant|Abrir el restaurante|Abrir o restaurante|افتح المطعم
Add a sample menu and tables to try it out|Weka menyu na meza za mfano ili kujaribu|Ajouter un menu et des tables d’exemple pour essayer|Añadir un menú y mesas de ejemplo para probar|Adicionar um menu e mesas de exemplo para experimentar|أضف قائمة وطاولات تجريبية
Thank you, see you again soon|Asante, karibu tena|Merci, à bientôt|Gracias, hasta pronto|Obrigado, até breve|شكرًا، نراك قريبًا
Restaurant, café or bar|Mkahawa, café au baa|Restaurant, café ou bar|Restaurante, cafetería o bar|Restaurante, café ou bar|مطعم أو مقهى أو بار
Tables, kitchen, takeaway and delivery|Meza, jikoni, ya kubeba na kupelekewa|Tables, cuisine, à emporter et livraison|Mesas, cocina, para llevar y a domicilio|Mesas, cozinha, para levar e entregas|طاولات ومطبخ وطلبات خارجية وتوصيل
Shop or supermarket|Duka au supamaketi|Magasin ou supermarché|Tienda o supermercado|Loja ou supermercado|متجر أو سوبرماركت
Barcodes, scales and a fast till|Misimbo pau, mizani na mauzo ya haraka|Codes-barres, balances et caisse rapide|Códigos de barras, balanzas y caja rápida|Códigos de barras, balanças e caixa rápida|باركود وموازين وصندوق سريع
Both|Vyote viwili|Les deux|Ambos|Ambos|كلاهما
A shop that also serves food|Duka linalouza pia chakula|Un magasin qui sert aussi à manger|Una tienda que también sirve comida|Uma loja que também serve comida|متجر يقدّم الطعام أيضًا
Wrong order|Oda si sahihi|Erreur de commande|Pedido equivocado|Pedido errado|طلب خاطئ
The guest changed their mind|Mgeni amebadilisha nia|Le client a changé d’avis|El cliente cambió de opinión|O cliente mudou de ideias|غيّر الضيف رأيه
It took too long|Ilichelewa sana|Trop d’attente|Tardó demasiado|Demorou demais|استغرق وقتًا طويلًا
Not as ordered|Si kama ilivyoagizwa|Pas conforme à la commande|No es lo que pidió|Não é o que foi pedido|ليس كما طُلب
Large|Kubwa|Grand|Grande|Grande|كبير
Size|Ukubwa|Taille|Tamaño|Tamanho|الحجم
Grill|Choma|Grill|Parrilla|Grelha|الشواية
Bar|Baa|Bar|Bar|Bar|البار
paid|imelipwa|payé|pagado|pago|مدفوع
Details|Maelezo|Détails|Detalles|Detalhes|التفاصيل
About|Takriban|Environ|Unos|Cerca de|حوالي
The ingredients are taken out of stock as wasted.|Viungo vinatolewa kwenye hisa kama vilivyoharibika.|Les ingrédients sortent du stock comme perte.|Los ingredientes salen del inventario como merma.|Os ingredientes saem do estoque como perda.|تُخصم المكونات من المخزون كهدر.
The owner sees this in Reports.|Mmiliki anaona hili kwenye Ripoti.|Le propriétaire le voit dans les Rapports.|El dueño lo ve en Informes.|O dono vê isto nos Relatórios.|يرى المالك هذا في التقارير.
Everything here moves onto the order you choose, and this one closes.|Kila kitu hapa kinahamia kwenye oda utakayochagua, na hii inafungwa.|Tout passe sur la commande choisie, et celle-ci se ferme.|Todo pasa al pedido que elija y este se cierra.|Tudo passa para o pedido que escolher e este fecha.|ينتقل كل شيء إلى الطلب الذي تختاره ويُغلق هذا.
Dine in|Kula hapa|Sur place|Comer aquí|Comer aqui|تناول هنا
Delivery|Ya kupelekewa|Livraison|A domicilio|Entrega|توصيل
Counter|Kaunta|Comptoir|Mostrador|Balcão|الكاونتر
Cook|Mpishi|Cuisinier|Cocinero|Cozinheiro|الطباخ
Address for this shop|Anwani ya duka hili|Adresse pour ce magasin|Dirección para esta tienda|Endereço para esta loja|العنوان الخاص بهذا المتجر
Also send the products on each sale|Tuma pia bidhaa za kila mauzo|Envoyer aussi les articles de chaque vente|Enviar también los productos de cada venta|Enviar também os produtos de cada venda|أرسل أيضًا منتجات كل عملية بيع
Cash out|Pesa iliyotolewa|Sortie d’espèces|Salida de efectivo|Saída de dinheiro|نقد خارج
Checking|Inakagua|Vérification|Comprobando|A verificar|جارٍ التحقق
Clear the list|Futa orodha|Vider la liste|Vaciar la lista|Limpar a lista|إفراغ القائمة
Connected to|Imeunganishwa na|Connecté à|Conectado a|Ligado a|متصل بـ
In Ojo Sentinels, open Setup, then Payment & till feeds. Add a Till system, choose the store, and copy the address. It works like a password, so it is not shown again here.|Kwenye Ojo Sentinels, fungua Setup, kisha Payment & till feeds. Ongeza Till system, chagua duka, na unakili anwani. Inafanya kazi kama nenosiri, kwa hiyo haionyeshwi tena hapa.|Dans Ojo Sentinels, ouvrez Setup, puis Payment & till feeds. Ajoutez un Till system, choisissez le magasin et copiez l’adresse. Elle sert de mot de passe, elle n’est donc plus affichée ici.|En Ojo Sentinels, abre Setup y luego Payment & till feeds. Añade un Till system, elige la tienda y copia la dirección. Funciona como una contraseña, por eso no se vuelve a mostrar aquí.|No Ojo Sentinels, abra Setup e depois Payment & till feeds. Adicione um Till system, escolha a loja e copie o endereço. Funciona como uma senha, por isso não volta a ser mostrado aqui.|في Ojo Sentinels افتح Setup ثم Payment & till feeds. أضف Till system واختر المتجر وانسخ العنوان. يعمل مثل كلمة المرور، لذلك لا يظهر هنا مرة أخرى.
It arrived|Imefika|Elle est arrivée|Ha llegado|Chegou|وصلت
Last sent|Ilitumwa mwisho|Dernier envoi|Último envío|Último envio|آخر إرسال
Leave it|Iache|Laisser|Dejarla|Deixar|اتركها
Let only one system send invoices to KRA. When eTIMS is on here, keep KRA off Live in Ojo Sentinels, or every sale is reported twice.|Acha mfumo mmoja tu utume ankara kwa KRA. eTIMS ikiwa imewashwa hapa, usiweke KRA kwenye Live katika Ojo Sentinels, la sivyo kila mauzo yataripotiwa mara mbili.|Un seul système doit envoyer les factures à la KRA. Si eTIMS est activé ici, ne mettez pas KRA sur Live dans Ojo Sentinels, sinon chaque vente est déclarée deux fois.|Solo un sistema debe enviar facturas a la KRA. Si eTIMS está activo aquí, no pongas KRA en Live en Ojo Sentinels, o cada venta se declarará dos veces.|Deixe só um sistema enviar faturas à KRA. Se o eTIMS estiver ligado aqui, não ponha a KRA em Live no Ojo Sentinels, ou cada venda é declarada duas vezes.|اجعل نظامًا واحدًا فقط يرسل الفواتير إلى KRA. إذا كان eTIMS مفعّلًا هنا فلا تجعل KRA على Live في Ojo Sentinels، وإلا سُجّلت كل عملية بيع مرتين.
Needs a look|Inahitaji kuangaliwa|À vérifier|Hay que revisarlo|Precisa de atenção|يحتاج إلى مراجعة
Not accepted|Haikukubaliwa|Refusé|No aceptado|Não aceite|لم تُقبل
Not connected. Nothing is being sent.|Haijaunganishwa. Hakuna kinachotumwa.|Non connecté. Rien n’est envoyé.|Sin conexión. No se envía nada.|Não ligado. Nada está a ser enviado.|غير متصل. لا يُرسل أي شيء.
Ojo Sentinels could not handle this one.|Ojo Sentinels imeshindwa kushughulikia hii.|Ojo Sentinels n’a pas pu traiter celle-ci.|Ojo Sentinels no pudo procesar esta.|O Ojo Sentinels não conseguiu tratar esta.|تعذّر على Ojo Sentinels معالجة هذه العملية.
Ojo Sentinels counts a sale twice if it is sent twice, so these are not sent again until you say so.|Ojo Sentinels huhesabu mauzo mara mbili yakitumwa mara mbili, kwa hiyo haya hayatumwi tena mpaka useme.|Ojo Sentinels compte deux fois une vente envoyée deux fois. Celles-ci ne sont donc pas renvoyées sans votre accord.|Ojo Sentinels cuenta dos veces una venta enviada dos veces, por eso estas no se reenvían hasta que tú lo digas.|O Ojo Sentinels conta duas vezes uma venda enviada duas vezes, por isso estas só são reenviadas quando disser.|يحسب Ojo Sentinels عملية البيع مرتين إذا أُرسلت مرتين، لذلك لا يُعاد إرسال هذه العمليات إلا بموافقتك.
Ojo Sentinels does not know this address. Make a new one there and connect again.|Ojo Sentinels haitambui anwani hii. Tengeneza mpya huko kisha uunganishe tena.|Ojo Sentinels ne connaît pas cette adresse. Créez-en une nouvelle là-bas et reconnectez.|Ojo Sentinels no reconoce esta dirección. Crea una nueva allí y vuelve a conectar.|O Ojo Sentinels não conhece este endereço. Crie um novo lá e ligue outra vez.|لا يعرف Ojo Sentinels هذا العنوان. أنشئ عنوانًا جديدًا هناك ثم اتصل مرة أخرى.
Ojo Sentinels is connected|Ojo Sentinels imeunganishwa|Ojo Sentinels est connecté|Ojo Sentinels está conectado|O Ojo Sentinels está ligado|تم توصيل Ojo Sentinels
Ojo Sentinels is disconnected|Ojo Sentinels imetenganishwa|Ojo Sentinels est déconnecté|Ojo Sentinels está desconectado|O Ojo Sentinels foi desligado|تم فصل Ojo Sentinels
Ojo Sentinels is not answering.|Ojo Sentinels haijibu.|Ojo Sentinels ne répond pas.|Ojo Sentinels no responde.|O Ojo Sentinels não responde.|لا يستجيب Ojo Sentinels.
Ojo Sentinels is not connected|Ojo Sentinels haijaunganishwa|Ojo Sentinels n’est pas connecté|Ojo Sentinels no está conectado|O Ojo Sentinels não está ligado|Ojo Sentinels غير متصل
Ojo Sentinels needs a look|Ojo Sentinels inahitaji kuangaliwa|Ojo Sentinels à vérifier|Ojo Sentinels: hay que revisar|Ojo Sentinels precisa de atenção|Ojo Sentinels يحتاج إلى مراجعة
Paste the address Ojo Sentinels gave you.|Bandika anwani uliyopewa na Ojo Sentinels.|Collez l’adresse donnée par Ojo Sentinels.|Pega la dirección que te dio Ojo Sentinels.|Cole o endereço que o Ojo Sentinels lhe deu.|الصق العنوان الذي أعطاك إياه Ojo Sentinels.
Receipt number, till, cashier, amount and how it was paid. Customer details are never sent.|Namba ya risiti, kaunta ya malipo, keshia, kiasi na jinsi ililipwa. Taarifa za wateja hazitumwi kamwe.|Numéro de ticket, caisse, caissier, montant et mode de paiement. Les données des clients ne sont jamais envoyées.|Número de recibo, caja, cajero, importe y forma de pago. Los datos de los clientes nunca se envían.|Número do recibo, caixa, operador, valor e forma de pagamento. Os dados dos clientes nunca são enviados.|رقم الإيصال والصندوق والكاشير والمبلغ وطريقة الدفع. لا تُرسل بيانات العملاء أبدًا.
Reports every sale, refund and cash taken out, so Ojo Sentinels can check them against your cameras, stock and payments. The till works the same without it.|Huripoti kila mauzo, marejesho na pesa zinazotolewa, ili Ojo Sentinels izilinganishe na kamera, hisa na malipo yako. Mfumo unafanya kazi vilevile bila hiyo.|Transmet chaque vente, remboursement et sortie d’espèces, pour qu’Ojo Sentinels les compare à vos caméras, au stock et aux paiements. La caisse fonctionne aussi bien sans.|Informa de cada venta, reembolso y salida de efectivo para que Ojo Sentinels los compare con tus cámaras, existencias y pagos. La caja funciona igual sin él.|Comunica cada venda, reembolso e saída de dinheiro, para o Ojo Sentinels comparar com as câmaras, o stock e os pagamentos. A caixa funciona igual sem ele.|يبلغ عن كل بيع واسترداد ونقد خارج ليقارنها Ojo Sentinels بالكاميرات والمخزون والمدفوعات. يعمل الصندوق بالطريقة نفسها من دونه.
Selling carries on, and sales are sent later.|Mauzo yanaendelea, na yatatumwa baadaye.|La vente continue, l’envoi se fera plus tard.|Se sigue vendiendo y las ventas se envían después.|As vendas continuam e são enviadas mais tarde.|يستمر البيع وتُرسل العمليات لاحقًا.
Send all again|Tuma zote tena|Tout renvoyer|Reenviar todo|Enviar tudo outra vez|أعد إرسال الكل
That address belongs to no store. In Ojo Sentinels, make a new one and choose the store.|Anwani hiyo haina duka. Kwenye Ojo Sentinels, tengeneza mpya na uchague duka.|Cette adresse n’est liée à aucun magasin. Dans Ojo Sentinels, créez-en une nouvelle et choisissez le magasin.|Esa dirección no pertenece a ninguna tienda. En Ojo Sentinels, crea una nueva y elige la tienda.|Esse endereço não pertence a nenhuma loja. No Ojo Sentinels, crie um novo e escolha a loja.|هذا العنوان لا يخص أي متجر. أنشئ عنوانًا جديدًا في Ojo Sentinels واختر المتجر.
That address is not for a till. In Ojo Sentinels, make one for a Till system.|Anwani hiyo si ya mfumo wa mauzo. Kwenye Ojo Sentinels, tengeneza ya Till system.|Cette adresse n’est pas pour une caisse. Dans Ojo Sentinels, créez-en une pour un Till system.|Esa dirección no es para una caja. En Ojo Sentinels, crea una para un Till system.|Esse endereço não é para uma caixa. No Ojo Sentinels, crie um para um Till system.|هذا العنوان ليس لصندوق بيع. أنشئ في Ojo Sentinels عنوانًا من نوع Till system.
The address must start with https.|Anwani lazima ianze na https.|L’adresse doit commencer par https.|La dirección debe empezar por https.|O endereço tem de começar por https.|يجب أن يبدأ العنوان بـ https.
This may have arrived already. Look for it in Ojo Sentinels first.|Huenda hii imeshafika. Itafute kwanza kwenye Ojo Sentinels.|Celle-ci est peut-être déjà arrivée. Cherchez-la d’abord dans Ojo Sentinels.|Puede que ya haya llegado. Búscala primero en Ojo Sentinels.|Esta pode já ter chegado. Procure-a primeiro no Ojo Sentinels.|ربما وصلت هذه العملية بالفعل. ابحث عنها أولًا في Ojo Sentinels.
Turn this on once your products are in Ojo Sentinels with the same codes or barcodes. It holds any sale with a product it does not know until you review it.|Washa hii bidhaa zako zikiwa kwenye Ojo Sentinels zenye misimbo ileile. Huzuia mauzo yenye bidhaa isiyoijua mpaka uyakague.|Activez ceci quand vos articles sont dans Ojo Sentinels avec les mêmes codes ou codes-barres. Il bloque toute vente avec un article inconnu jusqu’à votre vérification.|Actívalo cuando tus productos estén en Ojo Sentinels con los mismos códigos. Retiene cualquier venta con un producto que no conoce hasta que la revises.|Ligue isto quando os produtos estiverem no Ojo Sentinels com os mesmos códigos. Ele retém qualquer venda com um produto que não conhece até a rever.|فعّل هذا بعد إضافة منتجاتك إلى Ojo Sentinels بالرموز نفسها. فهو يعلّق أي بيع فيه منتج لا يعرفه حتى تراجعه.
Waiting to be sent|Zinasubiri kutumwa|En attente d’envoi|Pendientes de envío|À espera de envio|بانتظار الإرسال
What is sent|Kinachotumwa|Ce qui est envoyé|Qué se envía|O que é enviado|ما يتم إرساله
Ojo Sentinels|Ojo Sentinels|Ojo Sentinels|Ojo Sentinels|Ojo Sentinels|Ojo Sentinels
`;
const ORDER = ['sw', 'fr', 'es', 'pt', 'ar'];
export const PACKS: Record<string, Record<string, string>> = Object.fromEntries(ORDER.map((l) => [l, {}]));
for (const line of TABLE.trim().split('\n')) { const [en, ...rest] = line.split('|'); rest.forEach((v, i) => { PACKS[ORDER[i]][en] = v; }); }

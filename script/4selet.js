

    document.querySelectorAll('a[href^="https://membros.zero7.com.br/fast-checkout/"]').forEach(link => {
        link.classList.add('link4selet');
    });

	document.querySelectorAll('a[href^="https://app.zero7.com.br/checkout/"]').forEach(link => {
        link.classList.add('link4selet');
    });

	document.querySelectorAll('a[href^="https://app.4st.com.br/checkout/"]').forEach(link => {
        link.classList.add('link4selet');
    });

	document.querySelectorAll('a[href^="https://app.4selet.com.br/checkout/"]').forEach(link => {
        link.classList.add('link4selet');
    });

    // Repassa a query da página (UTMs, fbclid…) aos links de checkout.
    // Idempotente (dez/2026): só acrescenta o parâmetro que o link ainda não
    // tem. Antes concatenava "?"+query às cegas e o script/blackPlanos.js
    // fazia o mesmo: o link saía "…&fbclid=X?utm_source=…" e o último
    // parâmetro chegava estragado no checkout.
    jQuery(document).ready(function($){
        var atual = new URLSearchParams(window.location.search);
        if (!atual.toString()) return;

        function comQuery(href) {
            var url;
            try { url = new URL(href, window.location.href); } catch (e) { return href; }
            atual.forEach(function (valor, chave) {
                if (!url.searchParams.has(chave)) url.searchParams.append(chave, valor);
            });
            return url.toString();
        }

        $(".link4selet").each(function () {
            var a = $(this).prop("tagName") == 'DIV' ? $(this).find("a") : $(this);
            var href = a.attr("href");
            if (href) a.attr("href", comQuery(href));
        });
    });

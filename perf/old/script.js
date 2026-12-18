document.addEventListener('DOMContentLoaded', () => {
    // 1. Intersection Observer for Scroll Animations
    const observerOptions = {
        root: null,
        rootMargin: '0px',
        threshold: 0.15
    };

    const handleIntersect = (entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                observer.unobserve(entry.target);
            }
        });
    };

    const observer = new IntersectionObserver(handleIntersect, observerOptions);

    // Elements already on screen at load are shown immediately (no fade-in delay
    // on above-the-fold content, which would hold back LCP); the rest animate in.
    const revealElements = document.querySelectorAll('.reveal');
    revealElements.forEach(el => {
        if (el.getBoundingClientRect().top < window.innerHeight) {
            el.classList.add('active');
        } else {
            observer.observe(el);
        }
    });

    // 1b. "On this page" table of contents (rail on wide screens, collapsible below)
    const tocLists = document.querySelectorAll('[data-toc-list]');
    const article = document.querySelector('.page-article');
    if (tocLists.length && article) {
        const headings = Array.prototype.filter.call(article.querySelectorAll('h2'), h =>
            !h.closest('#ocr-tool, .toc-inline, [data-toc-skip]'));
        if (headings.length < 3) {
            document.body.classList.add('no-toc');
        } else {
            headings.forEach((h, i) => { if (!h.id) h.id = 'sec-' + (i + 1); });
            tocLists.forEach(list => {
                const frag = document.createDocumentFragment();
                headings.forEach(h => {
                    const li = document.createElement('li');
                    const a = document.createElement('a');
                    a.className = 'toc-item';
                    a.href = '#' + h.id;
                    a.textContent = h.textContent.trim();
                    li.appendChild(a);
                    frag.appendChild(li);
                });
                list.appendChild(frag);
            });
            const inlineToc = document.querySelector('.toc-inline');
            if (inlineToc) {
                inlineToc.addEventListener('click', e => {
                    if (e.target.closest('.toc-item')) inlineToc.open = false;
                });
            }
            const railLinks = document.querySelectorAll('.rail-toc .toc-item');
            if (railLinks.length && 'IntersectionObserver' in window) {
                const byId = {};
                railLinks.forEach(a => { byId[a.getAttribute('href').slice(1)] = a; });
                const spy = new IntersectionObserver(entries => {
                    entries.forEach(entry => {
                        if (!entry.isIntersecting) return;
                        railLinks.forEach(a => a.classList.remove('is-active'));
                        const link = byId[entry.target.id];
                        if (link) link.classList.add('is-active');
                    });
                }, { rootMargin: '-80px 0px -70% 0px' });
                headings.forEach(h => spy.observe(h));
            }
        }
    }

    // 1d. Pause decorative infinite animations while their section is off screen
    // (keeps the main thread free for scrolling/interaction → better INP).
    if ('IntersectionObserver' in window) {
        const animSelectors = '.cursor, .json-output, .plate-scanner, .id-photo, .doc-1, .scan-line, .scanner-line';
        const animHosts = new Set();
        document.querySelectorAll(animSelectors).forEach(el => {
            const host = el.closest('section') || el.parentElement;
            if (host) animHosts.add(host);
        });
        if (animHosts.size) {
            const animObserver = new IntersectionObserver(entries => {
                entries.forEach(entry => entry.target.classList.toggle('anim-paused', !entry.isIntersecting));
            });
            animHosts.forEach(host => animObserver.observe(host));
        }
    }

    // 1c. Engagement events (GA4): related guides, TOC and OCR next-step clicks
    document.addEventListener('click', e => {
        if (typeof window.gtag !== 'function') return;
        const link = e.target.closest('a');
        if (!link) return;
        if (link.closest('.related-guides')) {
            const block = link.closest('[data-related]');
            window.gtag('event', 'related_click', {
                link_url: link.getAttribute('href'),
                placement: block ? block.getAttribute('data-related') : 'guide_footer'
            });
        } else if (link.classList.contains('toc-item')) {
            window.gtag('event', 'toc_click', {
                section_id: link.getAttribute('href').slice(1),
                toc_location: link.closest('.rail-toc') ? 'rail' : 'inline'
            });
        } else if (link.closest('.ocr-next')) {
            window.gtag('event', 'ocr_next_click', { link_url: link.getAttribute('href') });
        }
    }, true);

    // Language Dropdown Click / Touch handler
    const langDropdowns = document.querySelectorAll('.lang-dropdown');
    langDropdowns.forEach(dropdown => {
        const btn = dropdown.querySelector('.lang-dropdown-btn');
        if (btn) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const isOpen = dropdown.classList.toggle('open');
                btn.setAttribute('aria-expanded', String(isOpen));
            });
        }
    });

    document.addEventListener('click', (e) => {
        langDropdowns.forEach(dropdown => {
            if (!dropdown.contains(e.target)) {
                dropdown.classList.remove('open');
                const btn = dropdown.querySelector('.lang-dropdown-btn');
                if (btn) btn.setAttribute('aria-expanded', 'false');
            }
        });
    });

    // 2. Terminal Typing Effect
    const typingSpan = document.querySelector('.typing-effect');
    if (typingSpan) {
        const textToType = typingSpan.innerHTML;
        typingSpan.innerHTML = '';
        
        let i = 0;
        const typeWriter = () => {
            if (i < textToType.length) {
                typingSpan.innerHTML += textToType.charAt(i);
                i++;
                setTimeout(typeWriter, 40); // typing speed
            }
        };

        // We only want to trigger the typing effect once it's scrolled into view
        const terminalObserver = new IntersectionObserver((entries) => {
            if(entries[0].isIntersecting) {
                setTimeout(typeWriter, 400); // slight delay after showing up
                terminalObserver.disconnect();
            }
        }, observerOptions);

        terminalObserver.observe(document.querySelector('.terminal-container'));
    }

    // 3. Interactive Installation OS Tabs
    const osTabs = document.querySelectorAll('.os-tab');
    const osPanes = document.querySelectorAll('.os-pane');

    osTabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            // Remove active state from all tabs and panes
            osTabs.forEach(t => t.classList.remove('active'));
            osPanes.forEach(p => p.classList.remove('active'));
            
            // Set clicked tab to active
            const target = e.target;
            target.classList.add('active');
            
            // Activate corresponding pane
            const os = target.getAttribute('data-os');
            const targetPane = document.getElementById(`pane-${os}`);
            if (targetPane) {
                targetPane.classList.add('active');
            }
        });
    });

    // i18n Strings dictionary for dynamic components
    const currentLang = document.documentElement.lang || 'en';
    const i18n = {
        en: {
            copied: 'Copied!',
            noResults: 'No languages found. Try a different search term.',
            zeroFound: '0 languages found',
            showing: (count, total) => `Showing ${count} of ${total} languages`,
            showFewer: 'Show fewer',
            showAll: (total) => `Show all ${total} languages`,
            download: 'Download',
            downloadAria: (name) => `Download Tesseract ${name} language model`
        },
        es: {
            copied: '¡Copiado!',
            noResults: 'No se encontraron idiomas. Prueba con otro término de búsqueda.',
            zeroFound: '0 idiomas encontrados',
            showing: (count, total) => `Mostrando ${count} de ${total} idiomas`,
            showFewer: 'Mostrar menos',
            showAll: (total) => `Mostrar todos los ${total} idiomas`,
            download: 'Descargar',
            downloadAria: (name) => `Descargar modelo de idioma Tesseract para ${name}`
        },
        pt: {
            copied: 'Copiado!',
            noResults: 'Nenhum idioma encontrado. Tente um termo de pesquisa diferente.',
            zeroFound: '0 idiomas encontrados',
            showing: (count, total) => `Mostrando ${count} de ${total} idiomas`,
            showFewer: 'Mostrar menos',
            showAll: (total) => `Mostrar todos os ${total} idiomas`,
            download: 'Baixar',
            downloadAria: (name) => `Baixar modelo de idioma Tesseract para ${name}`
        },
        de: {
            copied: 'Kopiert!',
            noResults: 'Keine Sprachen gefunden. Versuchen Sie einen anderen Suchbegriff.',
            zeroFound: '0 Sprachen gefunden',
            showing: (count, total) => `Zeige ${count} von ${total} Sprachen`,
            showFewer: 'Weniger anzeigen',
            showAll: (total) => `Alle ${total} Sprachen anzeigen`,
            download: 'Herunterladen',
            downloadAria: (name) => `Tesseract Sprachmodell für ${name} herunterladen`
        },
        fr: {
            copied: 'Copié !',
            noResults: 'Aucune langue trouvée. Essayez un autre terme de recherche.',
            zeroFound: '0 langue trouvée',
            showing: (count, total) => `Affichage de ${count} sur ${total} langues`,
            showFewer: 'Afficher moins',
            showAll: (total) => `Afficher les ${total} langues`,
            download: 'Télécharger',
            downloadAria: (name) => `Télécharger le modèle de langue Tesseract pour ${name}`
        },
        it: {
            copied: 'Copiato!',
            noResults: 'Nessuna lingua trovata. Prova con un altro termine di ricerca.',
            zeroFound: '0 lingue trovate',
            showing: (count, total) => `Mostrando ${count} di ${total} lingue`,
            showFewer: 'Mostra meno',
            showAll: (total) => `Mostra tutte le ${total} lingue`,
            download: 'Scarica',
            downloadAria: (name) => `Scarica il modello linguistico Tesseract per ${name}`
        },
        ja: {
            copied: 'コピーしました！',
            noResults: '該当する言語が見つかりませんでした。別の検索キーワードをお試しください。',
            zeroFound: '0 言語見つかりました',
            showing: (count, total) => `${total} 言語中 ${count} 言語を表示`,
            showFewer: '折りたたむ',
            showAll: (total) => `全 ${total} 言語を表示`,
            download: 'ダウンロード',
            downloadAria: (name) => `Tesseract ${name} 言語モデルをダウンロード`
        },
        zh: {
            copied: '已复制！',
            noResults: '未找到语言模型。请尝试其他搜索词。',
            zeroFound: '找到 0 种语言',
            showing: (count, total) => `显示 ${total} 种语言中的 ${count} 种`,
            showFewer: '收起',
            showAll: (total) => `显示全部 ${total} 种语言`,
            download: '下载',
            downloadAria: (name) => `下载 Tesseract ${name} 语言模型`
        },
        tr: {
            copied: 'Kopyalandı!',
            noResults: 'Dil bulunamadı. Farklı bir arama terimi deneyin.',
            zeroFound: '0 dil bulundu',
            showing: (count, total) => `${total} dilden ${count} tanesi gösteriliyor`,
            showFewer: 'Daha az göster',
            showAll: (total) => `Tüm ${total} dili göster`,
            download: 'İndir',
            downloadAria: (name) => `Tesseract ${name} dil modelini indir`
        },
        id: {
            copied: 'Tersalin!',
            noResults: 'Bahasa tidak ditemukan. Coba kata kunci lain.',
            zeroFound: '0 bahasa ditemukan',
            showing: (count, total) => `Menampilkan ${count} dari ${total} bahasa`,
            showFewer: 'Tampilkan lebih sedikit',
            showAll: (total) => `Tampilkan semua ${total} bahasa`,
            download: 'Unduh',
            downloadAria: (name) => `Unduh model bahasa Tesseract ${name}`
        }
    };
    const t = i18n[currentLang] || i18n.en;

    // 4. Copy to Clipboard
    document.querySelectorAll('.copy-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const targetId = e.target.getAttribute('data-target');
            let targetEl;
            
            if (targetId) {
                targetEl = document.getElementById(targetId);
            } else {
                targetEl = e.target.closest('.terminal-container') || e.target.closest('.code-block-wrapper');
            }

            if (targetEl) {
                const codeEl = targetEl.querySelector('code') || targetEl.querySelector('.cmd-text') || targetEl.querySelector('.terminal-body') || targetEl;
                const textToCopy = codeEl.innerText.replace(/^\$ /gm, '').replace('Copied!', '').replace('¡Copiado!', '').trim();

                navigator.clipboard.writeText(textToCopy).then(() => {
                    const originalText = btn.innerText;
                    btn.innerText = t.copied;
                    setTimeout(() => btn.innerText = originalText, 2000);
                });
            }
        });
    });

    // ═══════════════════════════════════════════════════
    // 5. LANGUAGE SUPPORT — Database, Search & Filter
    //    SEO: each language name is rendered in the DOM
    //    so Google can index "tesseract arabic", etc.
    // ═══════════════════════════════════════════════════

    const TESSDATA_BASE = 'https://github.com/tesseract-ocr/tessdata/raw/main/';

    // Collapsible grid helpers
    const gridWrapper  = document.getElementById('lang-grid-wrapper');
    const gridFade     = document.getElementById('lang-grid-fade');
    const showMoreBtn  = document.getElementById('lang-show-more');
    const showMoreText = document.getElementById('lang-show-more-text');
    const toggleRow    = document.getElementById('lang-toggle-row');
    let   isExpanded   = false;

    function setExpanded(expand) {
        isExpanded = expand;
        if (gridWrapper) gridWrapper.classList.toggle('expanded', expand);
        if (showMoreBtn) {
            showMoreBtn.classList.toggle('is-expanded', expand);
            showMoreBtn.setAttribute('aria-expanded', String(expand));
        }
    }

    function updateShowMoreLabel(total) {
        if (!showMoreText) return;
        if (isExpanded) {
            showMoreText.textContent = t.showFewer;
        } else {
            showMoreText.textContent = t.showAll(total);
        }
    }

    const LANGUAGES = [
        // ── Latin Script ─────────────────────────────────
        { name: 'Afrikaans',           native: 'Afrikaans',            code: 'afr',     script: 'latin'    },
        { name: 'Albanian',            native: 'Shqip',                code: 'sqi',     script: 'latin'    },
        { name: 'Basque',              native: 'Euskara',              code: 'eus',     script: 'latin'    },
        { name: 'Bosnian',             native: 'Bosanski',             code: 'bos',     script: 'latin'    },
        { name: 'Breton',              native: 'Brezhoneg',            code: 'bre',     script: 'latin'    },
        { name: 'Catalan',             native: 'Català',               code: 'cat',     script: 'latin'    },
        { name: 'Cebuano',             native: 'Cebuano',              code: 'ceb',     script: 'latin'    },
        { name: 'Croatian',            native: 'Hrvatski',             code: 'hrv',     script: 'latin'    },
        { name: 'Czech',               native: 'Čeština',             code: 'ces',     script: 'latin'    },
        { name: 'Danish',              native: 'Dansk',                code: 'dan',     script: 'latin'    },
        { name: 'Dutch',               native: 'Nederlands',           code: 'nld',     script: 'latin'    },
        { name: 'English',             native: 'English',              code: 'eng',     script: 'latin'    },
        { name: 'Esperanto',           native: 'Esperanto',            code: 'epo',     script: 'latin'    },
        { name: 'Estonian',            native: 'Eesti',                code: 'est',     script: 'latin'    },
        { name: 'Filipino',            native: 'Filipino',             code: 'fil',     script: 'latin'    },
        { name: 'Finnish',             native: 'Suomi',                code: 'fin',     script: 'latin'    },
        { name: 'French',              native: 'Français',             code: 'fra',     script: 'latin'    },
        { name: 'Galician',            native: 'Galego',               code: 'glg',     script: 'latin'    },
        { name: 'German',              native: 'Deutsch',              code: 'deu',     script: 'latin'    },
        { name: 'Haitian Creole',      native: 'Kreyòl ayisyen',       code: 'hat',     script: 'latin'    },
        { name: 'Hungarian',           native: 'Magyar',               code: 'hun',     script: 'latin'    },
        { name: 'Icelandic',           native: 'Íslenska',             code: 'isl',     script: 'latin'    },
        { name: 'Indonesian',          native: 'Bahasa Indonesia',     code: 'ind',     script: 'latin'    },
        { name: 'Irish',               native: 'Gaeilge',              code: 'gle',     script: 'latin'    },
        { name: 'Italian',             native: 'Italiano',             code: 'ita',     script: 'latin'    },
        { name: 'Javanese',            native: 'Basa Jawa',            code: 'jav',     script: 'latin'    },
        { name: 'Latin',               native: 'Latina',               code: 'lat',     script: 'latin'    },
        { name: 'Latvian',             native: 'Latviešu',             code: 'lav',     script: 'latin'    },
        { name: 'Lithuanian',          native: 'Lietuvių',             code: 'lit',     script: 'latin'    },
        { name: 'Luxembourgish',       native: 'Lëtzebuergesch',       code: 'ltz',     script: 'latin'    },
        { name: 'Malay',               native: 'Bahasa Melayu',        code: 'msa',     script: 'latin'    },
        { name: 'Maltese',             native: 'Malti',                code: 'mlt',     script: 'latin'    },
        { name: 'Norwegian',           native: 'Norsk',                code: 'nor',     script: 'latin'    },
        { name: 'Occitan',             native: 'Occitan',              code: 'oci',     script: 'latin'    },
        { name: 'Polish',              native: 'Polski',               code: 'pol',     script: 'latin'    },
        { name: 'Portuguese',          native: 'Português',            code: 'por',     script: 'latin'    },
        { name: 'Romanian',            native: 'Română',               code: 'ron',     script: 'latin'    },
        { name: 'Slovak',              native: 'Slovenčina',           code: 'slk',     script: 'latin'    },
        { name: 'Slovenian',           native: 'Slovenščina',          code: 'slv',     script: 'latin'    },
        { name: 'Spanish',             native: 'Español',              code: 'spa',     script: 'latin'    },
        { name: 'Swahili',             native: 'Kiswahili',            code: 'swa',     script: 'latin'    },
        { name: 'Swedish',             native: 'Svenska',              code: 'swe',     script: 'latin'    },
        { name: 'Tagalog',             native: 'Tagalog',              code: 'tgl',     script: 'latin'    },
        { name: 'Turkish',             native: 'Türkçe',               code: 'tur',     script: 'latin'    },
        { name: 'Uzbek',               native: "O'zbek",               code: 'uzb',     script: 'latin'    },
        { name: 'Welsh',               native: 'Cymraeg',              code: 'cym',     script: 'latin'    },
        { name: 'Yoruba',              native: 'Yorùbá',               code: 'yor',     script: 'latin'    },
        // ── CJK ──────────────────────────────────────────
        { name: 'Chinese Simplified',  native: '简体中文',              code: 'chi_sim', script: 'cjk'      },
        { name: 'Chinese Traditional', native: '繁體中文',              code: 'chi_tra', script: 'cjk'      },
        { name: 'Japanese',            native: '日本語',                code: 'jpn',     script: 'cjk'      },
        { name: 'Korean',              native: '한국어',                code: 'kor',     script: 'cjk'      },
        // ── Arabic / RTL ─────────────────────────────────
        { name: 'Arabic',              native: 'العربية',              code: 'ara',     script: 'arabic'   },
        { name: 'Hebrew',              native: 'עברית',                code: 'heb',     script: 'arabic'   },
        { name: 'Kurdish',             native: 'کوردی',                code: 'kmr',     script: 'arabic'   },
        { name: 'Pashto',              native: 'پښتو',                 code: 'pus',     script: 'arabic'   },
        { name: 'Persian (Farsi)',     native: 'فارسی',                code: 'fas',     script: 'arabic'   },
        { name: 'Sindhi',              native: 'سنڌي',                 code: 'snd',     script: 'arabic'   },
        { name: 'Uyghur',              native: 'ئۇيغۇرچە',             code: 'uig',     script: 'arabic'   },
        { name: 'Urdu',                native: 'اردو',                 code: 'urd',     script: 'arabic'   },
        // ── Cyrillic ─────────────────────────────────────
        { name: 'Azerbaijani (Cyrl)', native: 'Azərbaycan',           code: 'aze_cyrl',script: 'cyrillic' },
        { name: 'Belarusian',          native: 'Беларуская',           code: 'bel',     script: 'cyrillic' },
        { name: 'Bulgarian',           native: 'Български',            code: 'bul',     script: 'cyrillic' },
        { name: 'Kazakh',              native: 'Қазақша',              code: 'kaz',     script: 'cyrillic' },
        { name: 'Kyrgyz',              native: 'Кыргызча',             code: 'kir',     script: 'cyrillic' },
        { name: 'Macedonian',          native: 'Македонски',           code: 'mkd',     script: 'cyrillic' },
        { name: 'Mongolian',           native: 'Монгол',               code: 'mon',     script: 'cyrillic' },
        { name: 'Russian',             native: 'Русский',              code: 'rus',     script: 'cyrillic' },
        { name: 'Serbian',             native: 'Српски',               code: 'srp',     script: 'cyrillic' },
        { name: 'Tajik',               native: 'Тоҷикӣ',              code: 'tgk',     script: 'cyrillic' },
        { name: 'Ukrainian',           native: 'Українська',           code: 'ukr',     script: 'cyrillic' },
        // ── Indic Scripts ────────────────────────────────
        { name: 'Bengali',             native: 'বাংলা',               code: 'ben',     script: 'indic'    },
        { name: 'Gujarati',            native: 'ગુજરાતી',             code: 'guj',     script: 'indic'    },
        { name: 'Hindi',               native: 'हिन्दी',               code: 'hin',     script: 'indic'    },
        { name: 'Kannada',             native: 'ಕನ್ನಡ',               code: 'kan',     script: 'indic'    },
        { name: 'Malayalam',           native: 'മലയാളം',               code: 'mal',     script: 'indic'    },
        { name: 'Marathi',             native: 'मराठी',                code: 'mar',     script: 'indic'    },
        { name: 'Nepali',              native: 'नेपाली',               code: 'nep',     script: 'indic'    },
        { name: 'Odia',                native: 'ଓଡ଼ିଆ',                code: 'ori',     script: 'indic'    },
        { name: 'Punjabi',             native: 'ਪੰਜਾਬੀ',              code: 'pan',     script: 'indic'    },
        { name: 'Sanskrit',            native: 'संस्कृतम्',             code: 'san',     script: 'indic'    },
        { name: 'Sinhala',             native: 'සිංහල',               code: 'sin',     script: 'indic'    },
        { name: 'Tamil',               native: 'தமிழ்',               code: 'tam',     script: 'indic'    },
        { name: 'Telugu',              native: 'తెలుగు',               code: 'tel',     script: 'indic'    },
        { name: 'Tibetan',             native: 'བོད་སྐད།',             code: 'bod',     script: 'indic'    },
        // ── Other Scripts ────────────────────────────────
        { name: 'Amharic',             native: 'አማርኛ',                code: 'amh',     script: 'other'    },
        { name: 'Armenian',            native: 'Հայերեն',              code: 'hye',     script: 'other'    },
        { name: 'Azerbaijani',         native: 'Azərbaycan',           code: 'aze',     script: 'other'    },
        { name: 'Georgian',            native: 'ქართული',              code: 'kat',     script: 'other'    },
        { name: 'Greek',               native: 'Ελληνικά',             code: 'ell',     script: 'other'    },
        { name: 'Khmer',               native: 'ភាសាខ្មែរ',           code: 'khm',     script: 'other'    },
        { name: 'Lao',                 native: 'ພາສາລາວ',              code: 'lao',     script: 'other'    },
        { name: 'Myanmar (Burmese)',    native: 'မြန်မာဘာသာ',           code: 'mya',     script: 'other'    },
        { name: 'Thai',                native: 'ภาษาไทย',              code: 'tha',     script: 'other'    },
        { name: 'Vietnamese',          native: 'Tiếng Việt',           code: 'vie',     script: 'other'    },
    ];

    const DL_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;

    function renderLanguages(list) {
        const grid = document.getElementById('lang-grid');
        const count = document.getElementById('lang-count');
        if (!grid) return;

        if (list.length === 0) {
            grid.innerHTML = `<div class="lang-no-results" role="status"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><p>${t.noResults}</p></div>`;
            count.textContent = t.zeroFound;
            return;
        }

        grid.innerHTML = list.map(lang => `
            <div class="lang-card" role="listitem" data-script="${lang.script}" data-name="${lang.name.toLowerCase()}">
                <div class="lang-name">${lang.name}</div>
                <div class="lang-native">${lang.native}</div>
                <div class="lang-card-footer">
                    <span class="lang-code">${lang.code}</span>
                    <a class="lang-dl"
                       href="${TESSDATA_BASE}${lang.code}.traineddata"
                       target="_blank"
                       rel="noopener noreferrer"
                       title="Download ${lang.name} tessdata model"
                       aria-label="${t.downloadAria(lang.name)}">
                        ${DL_ICON} ${t.download}
                    </a>
                </div>
            </div>
        `).join('');

        count.textContent = t.showing(list.length, LANGUAGES.length);
        updateShowMoreLabel(list.length);
    }

    // Filter state
    let activeScript = 'all';
    let searchQuery = '';

    function applyFilters() {
        const filtered = LANGUAGES.filter(lang => {
            const matchesScript = activeScript === 'all' || lang.script === activeScript;
            const q = searchQuery.toLowerCase().trim();
            const matchesSearch = !q
                || lang.name.toLowerCase().includes(q)
                || lang.native.toLowerCase().includes(q)
                || lang.code.toLowerCase().includes(q);
            return matchesScript && matchesSearch;
        });
        renderLanguages(filtered);

        // Auto-expand when actively searching or filtering so all results show
        const isFiltering = searchQuery.trim() !== '' || activeScript !== 'all';
        if (isFiltering) {
            setExpanded(true);
            if (toggleRow) toggleRow.classList.add('hidden');    // hide toggle while filtered
        } else {
            setExpanded(false);
            if (toggleRow) toggleRow.classList.remove('hidden'); // restore toggle
            updateShowMoreLabel(filtered.length);
        }
    }

    // Init render
    renderLanguages(LANGUAGES);

    // Search input
    const searchInput = document.getElementById('lang-search');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value;
            applyFilters();
        });
    }

    // Filter buttons
    document.querySelectorAll('.lang-filter').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.lang-filter').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeScript = btn.getAttribute('data-filter');
            applyFilters();
        });
    });

    // Show all / Show fewer toggle
    if (showMoreBtn) {
        showMoreBtn.addEventListener('click', () => {
            isExpanded = !isExpanded;
            setExpanded(isExpanded);
            updateShowMoreLabel(LANGUAGES.length);
            // Smooth scroll back to section top if collapsing
            if (!isExpanded) {
                const section = document.getElementById('languages');
                if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    }

    // 6. Mobile Menu Toggle
    const navToggle = document.querySelector('.nav-toggle');
    const navLinks = document.querySelector('.nav-links');

    if (navToggle && navLinks) {
        navToggle.addEventListener('click', () => {
            const isOpen = navToggle.classList.toggle('open');
            navLinks.classList.toggle('open');
            navToggle.setAttribute('aria-expanded', String(isOpen));
            
            // Prevent scrolling when menu is open
            document.body.style.overflow = isOpen ? 'hidden' : '';
        });

        // Close menu when a link is clicked
        navLinks.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                navToggle.classList.remove('open');
                navLinks.classList.remove('open');
                navToggle.setAttribute('aria-expanded', 'false');
                document.body.style.overflow = '';
            });
        });
    }

    // 7. Theme Switching Logic
    const themeToggle = document.getElementById('theme-toggle');
    const htmlElement = document.documentElement;

    // Check for saved theme or default to light mode
    const savedTheme = localStorage.getItem('theme');
    const currentTheme = savedTheme || 'light';

    // Apply initial theme
    htmlElement.setAttribute('data-theme', currentTheme);

    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            const isLight = htmlElement.getAttribute('data-theme') === 'light';
            const newTheme = isLight ? 'dark' : 'light';
            
            htmlElement.setAttribute('data-theme', newTheme);
            localStorage.setItem('theme', newTheme);
            
            // Add a temporary transition class to prevent "flash" of dark/light on all elements
            // during the switch (though transition is usually handled by CSS)
        });
    }

    // 8. Ezoic Standalone Ad Lifecycle & Dynamic Slot Fill Handling
    window.ezstandalone = window.ezstandalone || {};
    window.ezstandalone.cmd = window.ezstandalone.cmd || [];

    window.ezstandalone.cmd.push(function() {
        if (typeof window.ezstandalone.config === 'function') {
            window.ezstandalone.config({
                anchorAdPosition: "bottom"
            });
        }

        // Dynamically discover the Ezoic placeholders that are actually visible.
        // Hidden slots (rail below its breakpoint, collapsed containers) are not
        // requested, so they never count as unviewable impressions.
        var adVisible = function(el) {
            var wrapper = el.closest('.ezoic-ad-wrapper') || el;
            var minVw = parseInt(wrapper.getAttribute('data-ad-min-vw') || '0', 10);
            if (minVw && !window.matchMedia('(min-width: ' + minVw + 'px)').matches) return false;
            if (wrapper.offsetParent === null) return false;
            return wrapper.getBoundingClientRect().width > 0;
        };
        var placeholders = document.querySelectorAll('[id^="ezoic-pub-ad-placeholder-"]');
        var ids = [];
        placeholders.forEach(function(el) {
            if (!adVisible(el)) return;
            var id = parseInt(el.id.replace('ezoic-pub-ad-placeholder-', ''), 10);
            if (!isNaN(id) && ids.indexOf(id) === -1) {
                ids.push(id);
            }
        });

        if (ids.length > 0 && typeof window.ezstandalone.showAds === 'function') {
            window.ezstandalone.showAds.apply(window.ezstandalone, ids);
        }
    });

    // Ezoic ezSlotComplete event listener: dynamically manage wrapper classes & display based on fill status
    document.addEventListener("ezSlotComplete", function(event) {
        if (!event || !event.detail) return;
        
        var placeholderId = event.detail.placeholderId;
        var elem = placeholderId ? document.getElementById("ezoic-pub-ad-placeholder-" + placeholderId) : null;
        
        if (!elem && event.detail.slotId) {
            elem = document.getElementById(event.detail.slotId);
        }
        
        if (elem) {
            var wrapper = elem.closest(".ezoic-ad-wrapper");
            if (wrapper) {
                if (event.detail.filled) {
                    wrapper.classList.remove("is-empty");
                    wrapper.classList.add("is-filled");
                    wrapper.style.display = "";
                } else {
                    wrapper.classList.remove("is-filled");
                    wrapper.classList.add("is-empty");
                    wrapper.style.display = "none";
                }
            }
        }
    });

});


import { useI18n } from "@/i18n";
import { useLocation } from "react-router";

import "./Footer.css";

export default function Footer() {
  const { locale, t } = useI18n();

  return (
    <div className="footer">
      Lorem ipsum dolor sit, amet consectetur adipisicing elit. Laborum tempora non expedita voluptatum vitae neque officia sequi. Obcaecati suscipit
      repellendus cumque quia sequi minus voluptatem non iste. Magnam nobis natus fugiat alias, obcaecati architecto hic beatae nam maxime blanditiis maiores
      animi accusantium impedit repudiandae. Dolorum modi sed fugit itaque accusamus, possimus repudiandae laboriosam, nostrum amet tempore reiciendis corrupti
      in? Numquam ab, illo nobis iure neque accusantium, asperiores animi maxime dolore est voluptate praesentium magni temporibus maiores deleniti adipisci
      ullam ut quod. Dolorem necessitatibus nihil nesciunt ratione sapiente quo commodi quod placeat nam veniam, deleniti illo suscipit odio repudiandae ullam
      fuga temporibus, cumque cum delectus fugiat harum quae laboriosam libero. Amet in molestiae, dolores neque animi, dolor tempore fugit magni corrupti modi,
      reprehenderit ea qui ipsum laudantium atque deleniti minus. Error, accusantium. Optio explicabo, assumenda tempora accusantium corrupti reiciendis,
      repellat officia nesciunt eveniet odio excepturi dolorem magnam. Beatae similique at exercitationem, eveniet reiciendis mollitia asperiores vero!
      Excepturi quasi dolore possimus, assumenda architecto accusantium repudiandae, ex, iste temporibus error minus similique nemo exercitationem distinctio
      magni eveniet nulla adipisci laboriosam. Quasi necessitatibus atque in aperiam ad eaque quam est inventore, ducimus distinctio ea sed perferendis nemo
      incidunt esse libero eos deserunt optio natus?
    </div>
  );
}
